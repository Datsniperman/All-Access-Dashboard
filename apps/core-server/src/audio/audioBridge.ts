import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import type Database from 'better-sqlite3';
import type {
  AudioDeviceInfo,
  AudioMetersFrame,
  AudioRouteConfig,
  MidiMessageEvent,
  MidiPortInfo,
  RtaBand,
  RtaSmoothing,
  RtaSpectrumFrame,
} from '@all-access/protocol';

interface RouteRow {
  id: string;
  device_id: string;
  driver_type: string;
  channel_index: number;
  channel_label: string;
  target_role: string;
  calibration_offset_db: number;
  enabled: number;
}

export interface AudioBridgeCallbacks {
  onDevices: (devices: AudioDeviceInfo[]) => void;
  onMeters: (frame: AudioMetersFrame) => void;
  onRta: (frame: RtaSpectrumFrame) => void;
  onMidiEvent: (evt: MidiMessageEvent) => void;
  onStatusChange: (status: 'connected' | 'starting' | 'disconnected' | 'error') => void;
}

function buildOctaveCenters(smoothing: RtaSmoothing): number[] {
  const frac = smoothing === '1/12' ? 1 / 12 : smoothing === '1/6' ? 1 / 6 : 1 / 3;
  const out: number[] = [];
  for (let k = 0; ; k++) {
    const f = 20 * Math.pow(2, k * frac);
    if (f > 20000) break;
    out.push(Math.round(f * 10) / 10);
  }
  return out;
}

export class AudioBridge {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private status: 'connected' | 'starting' | 'disconnected' | 'error' = 'disconnected';
  private devices: AudioDeviceInfo[] = [];
  private midiPorts: MidiPortInfo[] = [];
  private recentMidiEvents: MidiMessageEvent[] = [];
  private rtaSmoothing: RtaSmoothing = '1/3';
  private meters: AudioMetersFrame = {
    ts: Date.now(),
    engineState: 'stopped',
    activeDeviceName: null,
    sampleRate: 48000,
    bufferSize: 256,
    channels: [],
  };
  private rtaSpectrum: RtaSpectrumFrame = {
    ts: Date.now(),
    sampleRate: 48000,
    smoothing: '1/3',
    sourceLabel: 'Idle',
    bands: [],
  };
  private simulationTimer: NodeJS.Timeout | null = null;
  private simulationPhase = 0;
  private leqSum = 0;
  private leqCount = 0;
  private lastMetersEmitMs = 0;
  private lastRtaEmitMs = 0;

  constructor(
    private readonly db: Database.Database,
    private readonly workspaceRoot: string,
    private readonly callbacks: AudioBridgeCallbacks,
  ) {}

  getStatus(): 'connected' | 'starting' | 'disconnected' | 'error' {
    return this.status;
  }

  getDevices(): AudioDeviceInfo[] {
    return this.devices;
  }

  getMidiPorts(): MidiPortInfo[] {
    return this.midiPorts;
  }

  getRecentMidiEvents(): MidiMessageEvent[] {
    return this.recentMidiEvents;
  }

  getLatestMeters(): AudioMetersFrame {
    return this.meters;
  }

  getLatestRta(): RtaSpectrumFrame {
    return this.rtaSpectrum;
  }

  getRoutes(): AudioRouteConfig[] {
    const rows = this.db
      .prepare('SELECT * FROM audio_routes ORDER BY channel_index ASC')
      .all() as RouteRow[];
    return rows.map((r) => ({
      id: r.id,
      deviceId: r.device_id,
      driverType: r.driver_type as AudioRouteConfig['driverType'],
      channelIndex: r.channel_index,
      channelLabel: r.channel_label,
      targetRole: r.target_role as AudioRouteConfig['targetRole'],
      calibrationOffsetDb: r.calibration_offset_db,
      enabled: r.enabled === 1,
    }));
  }

  upsertRoute(route: AudioRouteConfig): AudioRouteConfig[] {
    this.db
      .prepare(
        `INSERT INTO audio_routes (
          id, device_id, driver_type, channel_index, channel_label,
          target_role, calibration_offset_db, enabled
        ) VALUES (
          @id, @deviceId, @driverType, @channelIndex, @channelLabel,
          @targetRole, @calibrationOffsetDb, @enabled
        )
        ON CONFLICT(id) DO UPDATE SET
          device_id = excluded.device_id,
          driver_type = excluded.driver_type,
          channel_index = excluded.channel_index,
          channel_label = excluded.channel_label,
          target_role = excluded.target_role,
          calibration_offset_db = excluded.calibration_offset_db,
          enabled = excluded.enabled`,
      )
      .run({ ...route, enabled: route.enabled ? 1 : 0 });
    return this.getRoutes();
  }

  deleteRoute(routeId: string): AudioRouteConfig[] {
    this.db.prepare('DELETE FROM audio_routes WHERE id = ?').run(routeId);
    return this.getRoutes();
  }

  start(): void {
    const exePath = this.resolveSidecarBinary();
    if (!exePath) {
      this.setStatus('disconnected');
      return;
    }

    this.setStatus('starting');
    const child = spawn(exePath, ['--ipc'], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    this.proc = child;

    const rl = readline.createInterface({ input: child.stdout });
    rl.on('line', (line) => {
      this.handleSidecarLine(line);
    });

    child.stderr.on('data', (chunk: Buffer) => {
      const msg = chunk.toString('utf8').trim();
      if (msg) {
        console.error(`[audio-engine] ${msg}`);
      }
    });

    child.on('exit', (code) => {
      this.proc = null;
      this.setStatus(code !== 0 && code !== null ? 'error' : 'disconnected');
    });

    this.sendCommand({ cmd: 'list_devices' });
  }

  stop(): void {
    if (this.simulationTimer) {
      clearInterval(this.simulationTimer);
      this.simulationTimer = null;
    }
    if (this.proc) {
      this.sendCommand({ cmd: 'shutdown' });
      this.proc.kill();
      this.proc = null;
    }
    this.setStatus('disconnected');
  }

  refreshDevices(): void {
    if (this.proc) {
      this.sendCommand({ cmd: 'list_devices' });
    } else {
      this.start();
    }
  }

  startCapture(deviceId: string, sampleRate: number, bufferSize: number): void {
    this.toggleSimulation(false);
    this.sendCommand({
      cmd: 'start_capture',
      device_id: deviceId,
      sample_rate: sampleRate,
      buffer_size: bufferSize,
    });
  }

  stopCapture(): void {
    this.sendCommand({ cmd: 'stop_capture' });
    this.meters = {
      ...this.meters,
      ts: Date.now(),
      engineState: 'stopped',
      channels: [],
    };
    this.callbacks.onMeters(this.meters);
  }

  setRtaSmoothing(smoothing: RtaSmoothing): void {
    this.rtaSmoothing = smoothing;
    this.sendCommand({ cmd: 'set_rta_smoothing', smoothing });
  }

  resetLeq(): void {
    this.leqSum = 0;
    this.leqCount = 0;
  }

  sendMidi(portMatch: string, bytes: number[]): void {
    this.sendCommand({ cmd: 'send_midi', port_match: portMatch, bytes });
    const evt: MidiMessageEvent = {
      ts: Date.now(),
      portName: portMatch || 'Default MIDI Out',
      direction: 'out',
      status: bytes[0] ?? 0x90,
      data1: bytes[1] ?? 0,
      data2: bytes[2] ?? 0,
      summary: `TX [${bytes.map((b) => b.toString(16).padStart(2, '0')).join(' ')}]`,
    };
    this.recordMidiEvent(evt);
  }

  toggleSimulation(enabled: boolean): void {
    if (enabled && !this.simulationTimer) {
      this.simulationTimer = setInterval(() => {
        this.simulationPhase += 0.16;
        const routes = this.getRoutes().filter((r) => r.enabled);
        const channels = routes.map((r, idx) => {
          const wave =
            Math.sin(this.simulationPhase + idx * 1.1) * 6 +
            Math.cos(this.simulationPhase * 2.1) * 3.5;
          const rmsDbfs = Number((-20 + wave).toFixed(1));
          const peakDbfs = Number((rmsDbfs + 5.4).toFixed(1));
          const splFastDba = Number(
            Math.max(45, rmsDbfs + (r.calibrationOffsetDb || 94)).toFixed(1),
          );
          const splSlowDba = Number((splFastDba - 1.2).toFixed(1));
          const splImpulseDba = Number((splFastDba + 1.5).toFixed(1));
          const splDbc = Number((splFastDba + 2.4).toFixed(1));
          const splDbz = Number((splFastDba + 3.1).toFixed(1));
          if (idx === 0) {
            this.leqSum += Math.pow(10, splFastDba / 10);
            this.leqCount += 1;
          }
          const leqDba =
            this.leqCount > 0
              ? Number((10 * Math.log10(this.leqSum / this.leqCount)).toFixed(1))
              : splFastDba;

          return {
            routeId: r.id,
            channelIndex: r.channelIndex,
            rmsDbfs,
            peakDbfs,
            splDba: splFastDba,
            splDbc,
            splDbz,
            splFastDba,
            splSlowDba,
            splImpulseDba,
            leqDba,
            clipping: peakDbfs > -0.5,
          };
        });

        this.meters = {
          ts: Date.now(),
          engineState: 'simulated',
          activeDeviceName: 'Simulated Dante / Pink Noise Feed',
          sampleRate: 48000,
          bufferSize: 256,
          channels,
        };
        this.callbacks.onMeters(this.meters);

        const centers = buildOctaveCenters(this.rtaSmoothing);
        const bands: RtaBand[] = centers.map((freqHz, bIdx) => {
          const logPos = Math.log10(freqHz / 20) / 3;
          const pinkTilt = -18 - logPos * 14;
          const bump =
            Math.exp(-Math.pow((Math.log2(freqHz / 125) * 1.5), 2)) * 6 +
            Math.exp(-Math.pow((Math.log2(freqHz / 2200) * 1.8), 2)) * 4;
          const shimmer = Math.sin(this.simulationPhase * 1.7 + bIdx * 0.45) * 2.5;
          return {
            freqHz,
            magnitudeDb: Number(Math.max(-90, Math.min(-2, pinkTilt + bump + shimmer)).toFixed(1)),
          };
        });

        this.rtaSpectrum = {
          ts: Date.now(),
          sampleRate: 48000,
          smoothing: this.rtaSmoothing,
          sourceLabel: 'Simulated Pink Noise + Room Contour',
          bands,
        };
        this.callbacks.onRta(this.rtaSpectrum);
      }, 100);
    } else if (!enabled && this.simulationTimer) {
      clearInterval(this.simulationTimer);
      this.simulationTimer = null;
      this.meters = {
        ...this.meters,
        ts: Date.now(),
        engineState: this.proc ? 'probing' : 'stopped',
        channels: [],
      };
      this.callbacks.onMeters(this.meters);
    }
  }

  private recordMidiEvent(evt: MidiMessageEvent): void {
    this.recentMidiEvents = [evt, ...this.recentMidiEvents].slice(0, 25);
    this.callbacks.onMidiEvent(evt);
  }

  private sendCommand(cmd: Record<string, unknown>): void {
    if (!this.proc || !this.proc.stdin.writable) return;
    this.proc.stdin.write(`${JSON.stringify(cmd)}\n`);
  }

  private handleSidecarLine(raw: string): void {
    const trimmed = raw.trim();
    if (!trimmed) return;
    try {
      const msg = JSON.parse(trimmed) as {
        event: string;
        devices?: AudioDeviceInfo[];
        ports?: MidiPortInfo[];
        frame?: unknown;
        port?: string;
        bytes?: number[];
      };
      if (msg.event === 'ready') {
        this.setStatus('connected');
      } else if (msg.event === 'devices' && Array.isArray(msg.devices)) {
        this.setStatus('connected');
        this.devices = msg.devices;
        this.callbacks.onDevices(this.devices);
      } else if (msg.event === 'midi_ports' && Array.isArray(msg.ports)) {
        this.midiPorts = msg.ports;
      } else if (msg.event === 'meters' && msg.frame && !this.simulationTimer) {
        this.meters = msg.frame as AudioMetersFrame;
        const now = Date.now();
        if (now - this.lastMetersEmitMs >= 50) {
          this.lastMetersEmitMs = now;
          this.callbacks.onMeters(this.meters);
        }
      } else if (msg.event === 'rta' && msg.frame && !this.simulationTimer) {
        this.rtaSpectrum = msg.frame as RtaSpectrumFrame;
        const now = Date.now();
        if (now - this.lastRtaEmitMs >= 50) {
          this.lastRtaEmitMs = now;
          this.callbacks.onRta(this.rtaSpectrum);
        }
      } else if (msg.event === 'midi_sent' && msg.port) {
        const bytes = msg.bytes ?? [];
        this.recordMidiEvent({
          ts: Date.now(),
          portName: msg.port,
          direction: 'out',
          status: bytes[0] ?? 0,
          data1: bytes[1] ?? 0,
          data2: bytes[2] ?? 0,
          summary: `Hardware TX -> ${msg.port}`,
        });
      }
    } catch {
      // Ignore malformed log line from sidecar
    }
  }

  private setStatus(status: 'connected' | 'starting' | 'disconnected' | 'error'): void {
    if (this.status !== status) {
      this.status = status;
      this.callbacks.onStatusChange(status);
    }
  }

  private resolveSidecarBinary(): string | null {
    const candidates = [
      process.env.ALL_ACCESS_AUDIO_BIN,
      path.join(this.workspaceRoot, 'target', 'release', 'all-access-audio.exe'),
      path.join(this.workspaceRoot, 'target', 'debug', 'all-access-audio.exe'),
      path.join(this.workspaceRoot, 'target', 'release', 'all-access-audio'),
      path.join(this.workspaceRoot, 'target', 'debug', 'all-access-audio'),
    ].filter((p): p is string => Boolean(p));

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
    return null;
  }
}
