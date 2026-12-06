import { useState } from 'react';
import { Activity, Lock, Mic, Plus, RefreshCw, Square, Trash2, Volume2, X } from 'lucide-react';
import type {
  AudioDeviceInfo,
  AudioDriverType,
  AudioMetersFrame,
  AudioRouteConfig,
  AudioRouteTarget,
  MidiPortInfo,
} from '@all-access/protocol';
import { apiFetch } from '../../lib/api';

interface AudioDeviceMonitorWidgetProps {
  devices: AudioDeviceInfo[];
  routes: AudioRouteConfig[];
  midiPorts: MidiPortInfo[];
  meters: AudioMetersFrame;
  engineStatus: string;
  isAdmin?: boolean;
  canOperateAudio?: boolean;
  onRefresh: () => void;
  onToggleSimulation: (enabled: boolean) => void;
  onStartCapture: (deviceId: string, sampleRate: number, bufferSize: number) => void;
  onStopCapture: () => void;
  onSaveRoute?: (route: AudioRouteConfig) => void;
  onDeleteRoute?: (routeId: string) => void;
}

export function AudioDeviceMonitorWidget({
  devices,
  routes,
  midiPorts,
  meters,
  engineStatus,
  isAdmin = false,
  canOperateAudio = true,
  onRefresh,
  onToggleSimulation,
  onStartCapture,
  onStopCapture,
  onSaveRoute,
  onDeleteRoute,
}: AudioDeviceMonitorWidgetProps) {
  const [selectedCaptureDevice, setSelectedCaptureDevice] = useState('default-wasapi-in');
  const [sampleRate, setSampleRate] = useState(48000);
  const [bufferSize, setBufferSize] = useState(256);

  const [addingRoute, setAddingRoute] = useState(false);
  const [routeLabel, setRouteLabel] = useState('Aux Input 1');
  const [routeDeviceId, setRouteDeviceId] = useState('default-wasapi-in');
  const [routeDriverType, setRouteDriverType] = useState<AudioDriverType>('wasapi');
  const [routeChannelIndex, setRouteChannelIndex] = useState(0);
  const [routeTargetRole, setRouteTargetRole] = useState<AudioRouteTarget>('spl_rta');
  const [routeCalOffset, setRouteCalOffset] = useState(94);

  const isSimulating = meters.engineState === 'simulated';
  const isStreaming = meters.engineState === 'streaming';
  const asioDevices = devices.filter((d) => d.driverType === 'asio');
  const systemDevices = devices.filter(
    (d) => d.driverType === 'wasapi' || d.driverType === 'coreaudio' || d.driverType === 'alsa',
  );
  const wasapiInputs = systemDevices.filter((d) => d.inputChannels > 0);
  const sysDriverLabel = devices.some((d) => d.driverType === 'coreaudio')
    ? 'CoreAudio'
    : devices.some((d) => d.driverType === 'alsa')
      ? 'ALSA'
      : 'WASAPI';

  const handleSaveNewRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !routeLabel.trim()) return;
    const newRoute: AudioRouteConfig = {
      id: `route-${Date.now().toString(36)}`,
      deviceId: routeDeviceId,
      driverType: routeDriverType,
      channelIndex: routeChannelIndex,
      channelLabel: routeLabel.trim(),
      targetRole: routeTargetRole,
      calibrationOffsetDb: routeCalOffset,
      enabled: true,
    };
    if (onSaveRoute) {
      onSaveRoute(newRoute);
    } else {
      await apiFetch('/api/audio/routes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRoute),
      });
    }
    setAddingRoute(false);
  };

  const handleRemoveRoute = async (routeId: string) => {
    if (!isAdmin) return;
    if (onDeleteRoute) {
      onDeleteRoute(routeId);
    } else {
      await apiFetch(`/api/audio/routes/${encodeURIComponent(routeId)}`, {
        method: 'DELETE',
      });
    }
  };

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
            ({asioDevices.length} ASIO · {systemDevices.length} {sysDriverLabel} · {midiPorts.length} MIDI)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <select
            value={selectedCaptureDevice}
            onChange={(e) => setSelectedCaptureDevice(e.target.value)}
            className="max-w-[160px] rounded border border-[#232d3d] bg-[#111620] px-1.5 py-1 text-slate-200"
            title={`Select ${sysDriverLabel} capture input`}
          >
            <option value="default-wasapi-in">Default {sysDriverLabel} Input</option>
            {wasapiInputs.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name} ({d.inputChannels}ch)
              </option>
            ))}
          </select>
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
              disabled={!canOperateAudio}
              onClick={onStopCapture}
              className="flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/20 px-2.5 py-1 font-sans text-[11px] font-semibold text-red-200 disabled:opacity-40"
            >
              <Square className="h-3 w-3" /> Stop Live Mic
            </button>
          ) : (
            <button
              type="button"
              disabled={!canOperateAudio}
              onClick={() => onStartCapture(selectedCaptureDevice, sampleRate, bufferSize)}
              className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 font-sans text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
            >
              <Mic className="h-3 w-3" /> Live Capture
            </button>
          )}

          <button
            type="button"
            disabled={!canOperateAudio}
            onClick={() => onToggleSimulation(!isSimulating)}
            className={`flex items-center gap-1 rounded-lg border px-2 py-1 font-sans text-[11px] font-medium disabled:opacity-40 ${
              isSimulating
                ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
            }`}
          >
            <Activity className="h-3 w-3" />
            {isSimulating ? 'Stop Sim' : 'Test Meters'}
          </button>

          <button
            type="button"
            disabled={!canOperateAudio}
            onClick={onRefresh}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 font-sans text-[11px] text-slate-300 hover:bg-white/[0.08] disabled:opacity-40"
            title="Re-enumerate Windows ASIO, WASAPI & MIDI devices"
          >
            <RefreshCw className="h-3 w-3" /> Scan
          </button>
        </div>
      </div>

      {/* Live Channel Routing Matrix */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Per-Channel Audio Routing Matrix ({meters.sampleRate / 1000} kHz)
          </div>
          {isAdmin ? (
            <button
              type="button"
              onClick={() => setAddingRoute((v) => !v)}
              className="flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              {addingRoute ? (
                <>
                  <X className="h-3 w-3" /> Cancel
                </>
              ) : (
                <>
                  <Plus className="h-3 w-3" /> Add Route
                </>
              )}
            </button>
          ) : (
            <span className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
              <Lock className="h-3 w-3" /> Routing locked (Admin)
            </span>
          )}
        </div>

        {addingRoute && (
          <form
            onSubmit={(e) => void handleSaveNewRoute(e)}
            className="grid grid-cols-2 gap-1.5 rounded border border-[#1e2633] bg-[#080b10] p-2 text-[11px] sm:grid-cols-3"
          >
            <input
              type="text"
              required
              placeholder="Label (e.g. Balcony Mic)"
              value={routeLabel}
              onChange={(e) => setRouteLabel(e.target.value)}
              className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100"
            />
            <select
              value={routeDeviceId}
              onChange={(e) => {
                const val = e.target.value;
                setRouteDeviceId(val);
                const found = devices.find((d) => d.id === val || d.name === val);
                if (found) setRouteDriverType(found.driverType);
              }}
              className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-200"
            >
              <option value="default-wasapi-in">Default {sysDriverLabel} Input</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.driverType.toUpperCase()}] {d.name}
                </option>
              ))}
            </select>
            <select
              value={routeTargetRole}
              onChange={(e) => setRouteTargetRole(e.target.value as AudioRouteTarget)}
              className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-200"
            >
              <option value="spl_rta">SPL & RTA</option>
              <option value="broadcast_meter">Broadcast Meter</option>
              <option value="comms_stt">Comms STT</option>
              <option value="unassigned">Unassigned</option>
            </select>
            <label className="flex items-center gap-1 text-slate-400">
              Ch #
              <input
                type="number"
                min={1}
                max={64}
                value={routeChannelIndex + 1}
                onChange={(e) =>
                  setRouteChannelIndex(Math.max(0, (Number(e.target.value) || 1) - 1))
                }
                className="w-full rounded border border-[#263142] bg-[#0e131b] px-1.5 py-1 font-mono text-slate-100"
              />
            </label>
            <label className="flex items-center gap-1 text-slate-400">
              Cal dB
              <input
                type="number"
                step={0.5}
                value={routeCalOffset}
                onChange={(e) => setRouteCalOffset(Number(e.target.value) || 94)}
                className="w-full rounded border border-[#263142] bg-[#0e131b] px-1.5 py-1 font-mono text-slate-100"
              />
            </label>
            <button
              type="submit"
              className="rounded bg-emerald-500/20 px-2 py-1 font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
            >
              Save Route
            </button>
          </form>
        )}

        {routes.map((route) => {
          const chMeter = meters.channels.find(
            (c) => c.routeId === route.id || c.channelIndex === route.channelIndex,
          );
          const dbfs = chMeter?.rmsDbfs ?? -60;
          const pct = Math.max(0, Math.min(100, ((dbfs + 60) / 60) * 100));

          return (
            <div
              key={route.id}
              className="rounded border border-[#18202c] bg-[#080b10] px-2.5 py-1.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="truncate font-medium text-slate-200">
                  {route.channelLabel}{' '}
                  <span className="font-mono text-[10px] text-slate-500">
                    (Ch {route.channelIndex + 1})
                  </span>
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
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveRoute(route.id)}
                      className="rounded p-0.5 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                      title="Delete audio route (Admin)"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-black/50">
                <div
                  className={`meter-bar-gpu h-full w-full ${
                    dbfs > -6 ? 'bg-red-500' : dbfs > -18 ? 'bg-amber-400' : 'bg-emerald-500'
                  }`}
                  style={{ transform: `scaleX(${pct / 100})` }}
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
