import { useState } from 'react';
import { Activity, Mic, RefreshCw, Square, Volume2 } from 'lucide-react';
import type {
  AudioDeviceInfo,
  AudioMetersFrame,
  AudioRouteConfig,
  MidiPortInfo,
} from '@all-access/protocol';

interface AudioDeviceMonitorWidgetProps {
  devices: AudioDeviceInfo[];
  routes: AudioRouteConfig[];
  midiPorts: MidiPortInfo[];
  meters: AudioMetersFrame;
  engineStatus: string;
  onRefresh: () => void;
  onToggleSimulation: (enabled: boolean) => void;
  onStartCapture: (deviceId: string, sampleRate: number, bufferSize: number) => void;
  onStopCapture: () => void;
}

export function AudioDeviceMonitorWidget({
  devices,
  routes,
  midiPorts,
  meters,
  engineStatus,
  onRefresh,
  onToggleSimulation,
  onStartCapture,
  onStopCapture,
}: AudioDeviceMonitorWidgetProps) {
  const [sampleRate, setSampleRate] = useState(48000);
  const [bufferSize, setBufferSize] = useState(256);

  const isSimulating = meters.engineState === 'simulated';
  const isStreaming = meters.engineState === 'streaming';
  const asioDevices = devices.filter((d) => d.driverType === 'asio');
  const wasapiDevices = devices.filter((d) => d.driverType === 'wasapi');

  return (
    <div className="flex h-full flex-col gap-2.5">
      {/* Engine Status & Capture Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#18202c] bg-[#080b10] px-2.5 py-2">
        <div className="flex items-center gap-2 text-xs">
          <Volume2 className="h-4 w-4 text-sky-400" />
          <span className="font-semibold text-slate-200">
            Sidecar:{' '}
            <span
              className={
                engineStatus === 'connected' ? 'text-emerald-400' : 'text-amber-400'
              }
            >
              {engineStatus.toUpperCase()}
            </span>
          </span>
          <span className="font-mono text-[10px] text-slate-500">
            ({asioDevices.length} ASIO · {wasapiDevices.length} WASAPI · {midiPorts.length} MIDI)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <select
            value={sampleRate}
            onChange={(e) => setSampleRate(Number(e.target.value))}
            className="rounded border border-[#232d3d] bg-[#111620] px-1.5 py-1 text-slate-300"
          >
            <option value={44100}>44.1 kHz</option>
            <option value={48000}>48 kHz</option>
            <option value={96000}>96 kHz</option>
          </select>
          <select
            value={bufferSize}
            onChange={(e) => setBufferSize(Number(e.target.value))}
            className="rounded border border-[#232d3d] bg-[#111620] px-1.5 py-1 text-slate-300"
          >
            <option value={128}>128 smp</option>
            <option value={256}>256 smp</option>
            <option value={512}>512 smp</option>
          </select>

          {isStreaming ? (
            <button
              type="button"
              onClick={onStopCapture}
              className="flex items-center gap-1 rounded border border-red-500/40 bg-red-500/20 px-2 py-1 font-sans text-[11px] font-semibold text-red-200"
            >
              <Square className="h-3 w-3" /> Stop Live Mic
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStartCapture('default-wasapi-in', sampleRate, bufferSize)}
              className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 font-sans text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              <Mic className="h-3 w-3" /> Live Capture
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleSimulation(!isSimulating)}
            className={`flex items-center gap-1 rounded border px-2 py-1 font-sans text-[11px] font-medium ${
              isSimulating
                ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                : 'border-[#232d3d] bg-[#111620] text-slate-300 hover:bg-[#1a2230]'
            }`}
          >
            <Activity className="h-3 w-3" />
            {isSimulating ? 'Stop Sim' : 'Test Meters'}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="flex items-center gap-1 rounded border border-[#232d3d] bg-[#111620] px-2 py-1 font-sans text-[11px] text-slate-300 hover:bg-[#1a2230]"
            title="Re-enumerate Windows ASIO, WASAPI & MIDI devices"
          >
            <RefreshCw className="h-3 w-3" /> Scan
          </button>
        </div>
      </div>

      {/* Live Channel Routing Matrix */}
      <div className="flex flex-col gap-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Per-Channel Audio Routing Matrix ({meters.sampleRate / 1000} kHz)
        </div>
        {routes.map((route) => {
          const chMeter = meters.channels.find((c) => c.routeId === route.id);
          const dbfs = chMeter?.rmsDbfs ?? -60;
          const pct = Math.max(0, Math.min(100, ((dbfs + 60) / 60) * 100));

          return (
            <div
              key={route.id}
              className="rounded border border-[#18202c] bg-[#080b10] px-2.5 py-1.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="truncate font-medium text-slate-200">
                  {route.channelLabel}
                </span>
                <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className="rounded bg-[#111620] px-1.5 py-0.5 text-[10px] uppercase text-slate-400">
                    {route.targetRole}
                  </span>
                  <span className="text-sky-300">
                    {chMeter ? `${chMeter.splDba.toFixed(1)} dBA` : '-- dBA'}
                  </span>
                  <span className="text-slate-400">
                    {chMeter ? `${chMeter.rmsDbfs.toFixed(1)} dBFS` : '-∞'}
                  </span>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#151c27]">
                <div
                  className={`h-full transition-all duration-75 ${
                    dbfs > -6 ? 'bg-red-500' : dbfs > -18 ? 'bg-amber-400' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Discovered Windows ASIO + WASAPI Devices */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Windows Audio Drivers (ASIO Registry + WASAPI)
        </div>
        <div className="flex flex-col gap-1">
          {devices.map((dev) => (
            <div
              key={dev.id}
              className="flex items-center justify-between rounded border border-[#161e2b] bg-[#070a0f] px-2.5 py-1.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    dev.driverType === 'asio'
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'bg-slate-700/40 text-slate-300'
                  }`}
                >
                  {dev.driverType}
                </span>
                {dev.isDante && (
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                    DANTE
                  </span>
                )}
                <span className="truncate text-slate-200">{dev.name}</span>
              </div>
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                {dev.inputChannels}in/{dev.outputChannels}out · {dev.defaultSampleRate / 1000}kHz
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
