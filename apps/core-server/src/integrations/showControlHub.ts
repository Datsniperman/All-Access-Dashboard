import crypto from 'node:crypto';
import net from 'node:net';
import dgram from 'node:dgram';
import { WebSocket } from 'ws';
import type {
  CompanionState,
  ObsState,
  QsysState,
  VmixState,
} from '@all-access/protocol';

export class ShowControlHub {
  private obsState: ObsState = {
    connected: false,
    streaming: false,
    recording: false,
    programScene: 'Wide Stage',
    previewScene: 'Pastor Close-Up',
    scenes: ['Pre-Service Loop', 'Wide Stage', 'Pastor Close-Up', 'Pastor Wide + Lower Third', 'Lyrics Full'],
    fps: 59.94,
    droppedFrames: 0,
    kbps: 6200,
  };

  private vmixState: VmixState = {
    connected: false,
    streaming: false,
    recording: false,
    activeInput: 1,
    previewInput: 2,
    inputs: [
      { number: 1, title: 'CAM 1 - Center Wide', type: 'NDI' },
      { number: 2, title: 'CAM 2 - Stage Left', type: 'NDI' },
      { number: 3, title: 'ProPresenter Key/Fill', type: 'NDI' },
      { number: 4, title: 'Resi Return Loop', type: 'Capture' },
    ],
  };

  private qsysState: QsysState = {
    connected: false,
    mode: 'simulator',
    host: '127.0.0.1',
    designName: 'Main_Sanctuary_Core110f',
    controls: [
      { name: 'House_Master_Gain', value: 0.82, stringValue: '-2.0 dB', type: 'gain' },
      { name: 'Broadcast_Bus_Mute', value: 0, stringValue: 'unmuted', type: 'mute' },
      { name: 'Lobby_Zone_Gain', value: 0.65, stringValue: '-12.0 dB', type: 'gain' },
      { name: 'Snapshot_Worship_Live', value: 1, stringValue: 'Active', type: 'snapshot' },
    ],
  };

  private companionState: CompanionState = {
    connected: false,
    host: '127.0.0.1',
    port: 8000,
    lastPressedButton: null,
    buttons: [
      { id: '1/0/0', page: 1, row: 0, col: 0, label: 'ALL BLACKOUT', color: '#ef4444' },
      { id: '1/0/1', page: 1, row: 0, col: 1, label: 'WORSHIP SCENE', color: '#38bdf8' },
      { id: '1/0/2', page: 1, row: 0, col: 2, label: 'MESSAGE CUE', color: '#a855f7' },
      { id: '1/0/3', page: 1, row: 0, col: 3, label: 'STAGE ALERT', color: '#f59e0b' },
    ],
  };

  private obsWs: WebSocket | null = null;
  private obsReqCounter = 1;
  private obsConnParams = { host: '127.0.0.1', port: 4455, password: '' };

  constructor(private readonly onStateChange?: () => void) {}

  getState() {
    return {
      obs: this.obsState,
      vmix: this.vmixState,
      qsys: this.qsysState,
      companion: this.companionState,
    };
  }

  // ---------------- OBS Studio (obs-websocket v5) ----------------

  connectObs(host = '127.0.0.1', port = 4455, password = ''): void {
    this.obsConnParams = { host, port, password };
    try {
      this.obsWs?.close();
      const ws = new WebSocket(`ws://${host}:${port}`);
      this.obsWs = ws;

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString('utf8')) as {
            op: number;
            d: Record<string, unknown>;
          };
          if (msg.op === 0) {
            let authentication: string | undefined;
            const auth = msg.d.authentication as { challenge: string; salt: string } | undefined;
            if (auth && password) {
              const secret = crypto
                .createHash('sha256')
                .update(`${password}${auth.salt}`)
                .digest('base64');
              authentication = crypto
                .createHash('sha256')
                .update(`${secret}${auth.challenge}`)
                .digest('base64');
            }
            ws.send(JSON.stringify({ op: 1, d: { rpcVersion: 1, authentication } }));
          } else if (msg.op === 2) {
            this.obsState = { ...this.obsState, connected: true };
            this.sendObsRequest('GetSceneList');
            this.sendObsRequest('GetStreamStatus');
            this.sendObsRequest('GetRecordStatus');
            this.sendObsRequest('GetStats');
            this.onStateChange?.();
          } else if (msg.op === 5) {
            const eventType = msg.d.eventType as string | undefined;
            const eventData = (msg.d.eventData ?? {}) as Record<string, unknown>;
            if (eventType === 'CurrentProgramSceneChanged' && typeof eventData.sceneName === 'string') {
              this.obsState = { ...this.obsState, programScene: eventData.sceneName };
              this.onStateChange?.();
            } else if (eventType === 'StreamStateChanged') {
              this.obsState = { ...this.obsState, streaming: Boolean(eventData.outputActive) };
              this.onStateChange?.();
            } else if (eventType === 'RecordStateChanged') {
              this.obsState = { ...this.obsState, recording: Boolean(eventData.outputActive) };
              this.onStateChange?.();
            }
          } else if (msg.op === 7) {
            const reqType = msg.d.requestType as string | undefined;
            const resp = (msg.d.responseData ?? {}) as Record<string, unknown>;
            if (reqType === 'GetSceneList' && Array.isArray(resp.scenes)) {
              const names = resp.scenes
                .map((s) => (s as { sceneName?: string }).sceneName)
                .filter((s): s is string => Boolean(s));
              this.obsState = {
                ...this.obsState,
                scenes: names.length ? names : this.obsState.scenes,
                programScene:
                  (resp.currentProgramSceneName as string | undefined) ?? this.obsState.programScene,
              };
              this.onStateChange?.();
            } else if (reqType === 'GetStreamStatus') {
              this.obsState = { ...this.obsState, streaming: Boolean(resp.outputActive) };
              this.onStateChange?.();
            } else if (reqType === 'GetRecordStatus') {
              this.obsState = { ...this.obsState, recording: Boolean(resp.outputActive) };
              this.onStateChange?.();
            } else if (reqType === 'GetStats') {
              this.obsState = {
                ...this.obsState,
                fps: Number((Number(resp.activeFps ?? this.obsState.fps)).toFixed(2)),
                droppedFrames: Number(resp.renderSkippedFrames ?? this.obsState.droppedFrames),
              };
              this.onStateChange?.();
            }
          }
        } catch {
          // Ignore malformed OBS message
        }
      });

      ws.on('error', () => {
        this.obsState = { ...this.obsState, connected: false };
        this.onStateChange?.();
      });
      ws.on('close', () => {
        this.obsState = { ...this.obsState, connected: false };
        this.onStateChange?.();
      });
    } catch {
      this.obsState = { ...this.obsState, connected: false };
      this.onStateChange?.();
    }
  }

  syncObsNow(host?: string, port?: number, password?: string): ObsState {
    const targetHost = host ?? this.obsConnParams.host;
    const targetPort = port ?? this.obsConnParams.port;
    const targetPass = password ?? this.obsConnParams.password;
    if (
      this.obsWs?.readyState === WebSocket.OPEN &&
      targetHost === this.obsConnParams.host &&
      targetPort === this.obsConnParams.port
    ) {
      this.sendObsRequest('GetSceneList');
      this.sendObsRequest('GetStreamStatus');
      this.sendObsRequest('GetRecordStatus');
      this.sendObsRequest('GetStats');
    } else {
      this.connectObs(targetHost, targetPort, targetPass);
    }
    return this.obsState;
  }

  setObsScene(sceneName: string): ObsState {
    if (this.obsState.connected && this.obsWs?.readyState === WebSocket.OPEN) {
      this.sendObsRequest('SetCurrentProgramScene', { sceneName });
    }
    this.obsState = {
      ...this.obsState,
      programScene: sceneName,
      scenes: this.obsState.scenes.includes(sceneName)
        ? this.obsState.scenes
        : [...this.obsState.scenes, sceneName],
    };
    return this.obsState;
  }

  toggleObsStream(): ObsState {
    if (this.obsState.connected && this.obsWs?.readyState === WebSocket.OPEN) {
      this.sendObsRequest('ToggleStream');
    }
    this.obsState = { ...this.obsState, streaming: !this.obsState.streaming };
    return this.obsState;
  }

  toggleObsRecord(): ObsState {
    if (this.obsState.connected && this.obsWs?.readyState === WebSocket.OPEN) {
      this.sendObsRequest('ToggleRecord');
    }
    this.obsState = { ...this.obsState, recording: !this.obsState.recording };
    return this.obsState;
  }

  private sendObsRequest(requestType: string, requestData?: Record<string, unknown>): void {
    if (!this.obsWs || this.obsWs.readyState !== WebSocket.OPEN) return;
    this.obsWs.send(
      JSON.stringify({
        op: 6,
        d: {
          requestType,
          requestId: `req-${this.obsReqCounter++}`,
          requestData,
        },
      }),
    );
  }

  // ---------------- vMix TCP/HTTP API ----------------

  async pollVmix(host = '127.0.0.1', port = 8088): Promise<VmixState> {
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 700);
      const res = await fetch(`http://${host}:${port}/api/`, { signal: controller.signal });
      clearTimeout(t);
      if (res.ok) {
        const xml = await res.text();
        const activeMatch = xml.match(/<active>(\d+)<\/active>/);
        const previewMatch = xml.match(/<preview>(\d+)<\/preview>/);
        const recording = /<recording>True<\/recording>/i.test(xml);
        const streaming = /<streaming>True<\/streaming>/i.test(xml);
        this.vmixState = {
          ...this.vmixState,
          connected: true,
          activeInput: activeMatch ? Number(activeMatch[1]) : this.vmixState.activeInput,
          previewInput: previewMatch ? Number(previewMatch[1]) : this.vmixState.previewInput,
          recording,
          streaming,
        };
      }
    } catch {
      this.vmixState = { ...this.vmixState, connected: false };
    }
    return this.vmixState;
  }

  async triggerVmix(action: 'cut' | 'preview', input = 1, host = '127.0.0.1', port = 8088): Promise<VmixState> {
    const fn = action === 'cut' ? 'CutDirect' : 'PreviewInput';
    try {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 600);
      await fetch(`http://${host}:${port}/api/?Function=${fn}&Input=${input}`, {
        signal: controller.signal,
      });
    } catch {
      // Simulator fallback
    }
    if (action === 'cut') {
      this.vmixState = { ...this.vmixState, activeInput: input };
    } else {
      this.vmixState = { ...this.vmixState, previewInput: input };
    }
    return this.vmixState;
  }

  // ---------------- Bitfocus Companion HTTP API ----------------

  async pressCompanionButton(
    page: number,
    row: number,
    col: number,
    host = this.companionState.host,
    port = this.companionState.port,
  ): Promise<CompanionState> {
    const btnId = `${page}/${row}/${col}`;
    let connected = false;
    try {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 600);
      const res = await fetch(
        `http://${host}:${port}/api/location/${page}/${row}/${col}/press`,
        { method: 'POST', signal: controller.signal },
      );
      connected = res.ok;
    } catch {
      connected = false;
    }

    this.companionState = {
      ...this.companionState,
      connected,
      lastPressedButton: btnId,
    };
    return this.companionState;
  }

  // ---------------- Q-SYS Core QRC (JSON-RPC TCP :1710) & DIY Adapter ----------------

  async setQsysControl(
    name: string,
    value: number,
    host = this.qsysState.host,
    port = 1710,
  ): Promise<QsysState> {
    const liveOk = await this.sendQrcCommand(host, port, 'Control.Set', { Name: name, Value: value });
    this.qsysState = {
      ...this.qsysState,
      connected: liveOk,
      mode: liveOk ? 'qsys-qrc' : 'simulator',
      controls: this.qsysState.controls.map((c) => {
        if (c.name !== name) return c;
        const str =
          c.type === 'mute'
            ? value >= 0.5
              ? 'MUTED'
              : 'unmuted'
            : c.type === 'gain'
              ? `${((value - 0.85) * 60).toFixed(1)} dB`
              : value >= 0.5
                ? 'Active'
                : 'Off';
        return { ...c, value, stringValue: str };
      }),
    };
    return this.qsysState;
  }

  /**
   * DIY DSP/Control fallback adapter for venues without Q-SYS (generic TCP, UDP, or HTTP webhook).
   */
  async sendDiyControl(params: {
    protocol: 'http' | 'udp' | 'tcp';
    host: string;
    port: number;
    payload: string;
  }): Promise<boolean> {
    if (params.protocol === 'http') {
      try {
        const res = await fetch(`http://${params.host}:${params.port}${params.payload}`, {
          method: 'POST',
        });
        return res.ok;
      } catch {
        return false;
      }
    }
    if (params.protocol === 'udp') {
      return new Promise((resolve) => {
        const sock = dgram.createSocket('udp4');
        sock.send(Buffer.from(params.payload, 'utf8'), params.port, params.host, (err) => {
          sock.close();
          resolve(!err);
        });
      });
    }
    return new Promise((resolve) => {
      const sock = net.createConnection({ host: params.host, port: params.port, timeout: 700 });
      sock.on('connect', () => {
        sock.write(`${params.payload}\n`);
        sock.end();
        resolve(true);
      });
      sock.on('error', () => resolve(false));
      sock.on('timeout', () => {
        sock.destroy();
        resolve(false);
      });
    });
  }

  private sendQrcCommand(
    host: string,
    port: number,
    method: string,
    params: Record<string, unknown>,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      const sock = net.createConnection({ host, port, timeout: 600 });
      sock.on('connect', () => {
        const frame = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });
        sock.write(`${frame}\0`);
        sock.end();
        resolve(true);
      });
      sock.on('error', () => resolve(false));
      sock.on('timeout', () => {
        sock.destroy();
        resolve(false);
      });
    });
  }

  stop(): void {
    this.obsWs?.close();
    this.obsWs = null;
  }
}
