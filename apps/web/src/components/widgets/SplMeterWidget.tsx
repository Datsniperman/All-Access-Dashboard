import { useEffect, useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import type {
  AudioMetersFrame,
  AudioRouteConfig,
  SmaartTelemetry,
} from '@all-access/protocol';

type SplWeighting = 'dBA' | 'dBC' | 'dBZ';
type SplSpeed = 'fast' | 'slow' | 'impulse' | 'leq';

interface SplMeterWidgetProps {
  meters: AudioMetersFrame;
  routes: AudioRouteConfig[];
  smaart: SmaartTelemetry;
  settings: Record<string, unknown>;
  isAdmin?: boolean;
  onUpdateSettings: (next: Record<string, unknown>) => void;
  onSaveAudioRoute: (route: AudioRouteConfig) => void;
  onResetLeq: () => void;
  onToggleSimulation: (enabled: boolean) => void;
}

export function SplMeterWidget({
  meters,
  routes,
  smaart,
  settings,
  isAdmin = true,
  onUpdateSettings,
  onSaveAudioRoute,
  onResetLeq,
  onToggleSimulation,
}: SplMeterWidgetProps) {
  const [showSettings, setShowSettings] = useState(false);
  const [localSettings, setLocalSettings] = useState<Record<string, unknown>>(settings);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const applySetting = (patch: Record<string, unknown>) => {
    const next = { ...localSettings, ...patch };
    setLocalSettings(next);
    onUpdateSettings(next);
  };

  const weighting = (localSettings.weighting as SplWeighting | undefined) ?? 'dBA';
  const speed = (localSettings.speed as SplSpeed | undefined) ?? 'fast';
  const selectedRouteId =
    (localSettings.routeId as string | undefined) ?? routes[0]?.id ?? 'route-spl-1';
  const warnDb = Number(localSettings.warnDba ?? 97);
  const critDb = Number(localSettings.critDba ?? 102);

  const selectedRoute = routes.find((r) => r.id === selectedRouteId) ?? routes[0];
  const ch =
    meters.channels.find((c) => c.routeId === selectedRouteId) ?? meters.channels[0];

  const computePrimaryValue = (): number => {
    if (!ch) {
      if (!smaart.connected) return 0;
      if (weighting === 'dBC') return smaart.splDbc;
      if (speed === 'leq') return smaart.leq15mDba;
      return smaart.splDba;
    }
    const baseFast = ch.splFastDba ?? ch.splDba;
    if (weighting === 'dBC') {
      const offset = (ch.splDbc ?? baseFast + 2) - baseFast;
      if (speed === 'slow') return ch.splSlowDba + offset;
      if (speed === 'impulse') return (ch.splImpulseDba ?? baseFast + 1.5) + offset;
      if (speed === 'leq') return ch.leqDba + offset;
      return ch.splDbc;
    }
    if (weighting === 'dBZ') {
      const flat = ch.splDbz ?? baseFast + 3;
      const offset = flat - baseFast;
      if (speed === 'slow') return ch.splSlowDba + offset;
      if (speed === 'impulse') return (ch.splImpulseDba ?? baseFast + 1.5) + offset;
      if (speed === 'leq') return ch.leqDba + offset;
      return flat;
    }
    // dBA
    if (speed === 'slow') return ch.splSlowDba;
    if (speed === 'impulse') return ch.splImpulseDba ?? baseFast;
    if (speed === 'leq') return ch.leqDba;
    return ch.splFastDba;
  };

  const primaryVal = computePrimaryValue();
  const isLive = Boolean(ch) || smaart.connected;

  const alertColor =
    primaryVal >= critDb
      ? 'text-red-400 border-red-500/50 bg-red-500/10'
      : primaryVal >= warnDb
        ? 'text-amber-400 border-amber-500/40 bg-amber-500/10'
        : 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';

  const barPct = Math.max(0, Math.min(100, ((primaryVal - 50) / 60) * 100));

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2 font-mono text-[10px] uppercase text-slate-400">
        <span className="truncate">
          {ch
            ? `${selectedRoute?.channelLabel ?? meters.activeDeviceName}`
            : smaart.connected
              ? 'Smaart API'
              : 'No Signal'}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {!ch && (
            <button
              type="button"
              onClick={() => onToggleSimulation(true)}
              className="rounded border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-200 hover:bg-sky-500/25"
            >
              Test SPL
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className={`rounded border p-1 ${
              showSettings
                ? 'border-sky-500/50 bg-sky-500/20 text-sky-200'
                : 'border-[#1e2633] bg-[#111620] text-slate-400 hover:text-slate-100'
            }`}
            title="SPL Meter Settings (Speed, Weighting, Calibration, Thresholds)"
          >
            <SlidersHorizontal className="h-3 w-3" />
          </button>
        </div>
      </div>

      {showSettings && (
        <div className="space-y-2 rounded border border-[#1e2633] bg-[#06080c] p-2.5 text-[11px]">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 font-mono text-[10px] text-slate-400">
              WEIGHTING
              <select
                value={weighting}
                onChange={(e) => applySetting({ weighting: e.target.value })}
                className="rounded border border-[#232d3d] bg-[#0e131b] px-1.5 py-1 text-slate-100"
              >
                <option value="dBA">A-Weighted (dBA)</option>
                <option value="dBC">C-Weighted (dBC)</option>
                <option value="dBZ">Flat / Z (dBZ)</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 font-mono text-[10px] text-slate-400">
              RESPONSE SPEED
              <select
                value={speed}
                onChange={(e) => applySetting({ speed: e.target.value })}
                className="rounded border border-[#232d3d] bg-[#0e131b] px-1.5 py-1 text-slate-100"
              >
                <option value="fast">Fast (125 ms)</option>
                <option value="slow">Slow (1000 ms)</option>
                <option value="impulse">Impulse (35 ms)</option>
                <option value="leq">Leq (Integrated)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 font-mono text-[10px] text-slate-400">
              INPUT SOURCE
              <select
                value={selectedRouteId}
                onChange={(e) => applySetting({ routeId: e.target.value })}
                className="rounded border border-[#232d3d] bg-[#0e131b] px-1.5 py-1 text-slate-100"
              >
                {routes.map((rt) => (
                  <option key={rt.id} value={rt.id}>
                    {rt.channelLabel}
                  </option>
                ))}
              </select>
            </label>

            {selectedRoute && (
              <label className="flex flex-col gap-1 font-mono text-[10px] text-slate-400">
                CAL OFFSET (dB)
                <input
                  type="number"
                  step="0.5"
                  disabled={!isAdmin}
                  defaultValue={selectedRoute.calibrationOffsetDb}
                  onBlur={(e) =>
                    onSaveAudioRoute({
                      ...selectedRoute,
                      calibrationOffsetDb: Number(e.target.value) || 0,
                    })
                  }
                  className="studio-input px-2 py-1 disabled:opacity-50"
                />
              </label>
            )}
          </div>

          <div className="flex items-end justify-between gap-2">
            <label className="flex flex-col gap-1 font-mono text-[10px] text-amber-300">
              WARN (dB)
              <input
                type="number"
                value={warnDb}
                onChange={(e) => applySetting({ warnDba: Number(e.target.value) || 97 })}
                className="w-16 rounded border border-[#232d3d] bg-[#0e131b] px-1.5 py-1 text-slate-100"
              />
            </label>
            <label className="flex flex-col gap-1 font-mono text-[10px] text-red-300">
              CRIT (dB)
              <input
                type="number"
                value={critDb}
                onChange={(e) => applySetting({ critDba: Number(e.target.value) || 102 })}
                className="w-16 rounded border border-[#232d3d] bg-[#0e131b] px-1.5 py-1 text-slate-100"
              />
            </label>
            <button
              type="button"
              onClick={onResetLeq}
              className="flex items-center gap-1 rounded border border-[#232d3d] bg-[#111620] px-2 py-1 font-mono text-[10px] text-slate-200 hover:bg-[#1a2230]"
            >
              <RotateCcw className="h-3 w-3" /> Reset Leq
            </button>
          </div>
        </div>
      )}

      <div
        className={`my-auto flex flex-col items-center justify-center rounded-xl border px-3 py-3 ${
          isLive ? alertColor : 'studio-inset text-slate-500'
        }`}
      >
        <div className="font-mono text-5xl font-bold tracking-tight tabular-nums">
          {isLive ? primaryVal.toFixed(1) : '--.-'}
        </div>
        <div className="mt-0.5 font-mono text-[11px] font-semibold uppercase tracking-widest">
          {weighting} {speed}
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-black/50">
          <div
            className={`meter-bar-gpu h-full w-full ${
              primaryVal >= critDb
                ? 'bg-red-500'
                : primaryVal >= warnDb
                  ? 'bg-amber-400'
                  : 'bg-emerald-500'
            }`}
            style={{ transform: `scaleX(${isLive ? barPct / 100 : 0})` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-4 gap-1 font-mono text-[10px] tabular-nums">
        <div className="rounded border border-[#18202c] bg-[#080b10] px-1.5 py-1">
          <div className="text-[9px] uppercase text-slate-500">dBA</div>
          <div className="font-semibold text-slate-200">
            {isLive ? (ch?.splDba ?? smaart.splDba).toFixed(1) : '--'}
          </div>
        </div>
        <div className="rounded border border-[#18202c] bg-[#080b10] px-1.5 py-1">
          <div className="text-[9px] uppercase text-slate-500">dBC</div>
          <div className="font-semibold text-slate-200">
            {isLive ? (ch?.splDbc ?? smaart.splDbc).toFixed(1) : '--'}
          </div>
        </div>
        <div className="rounded border border-[#18202c] bg-[#080b10] px-1.5 py-1">
          <div className="text-[9px] uppercase text-slate-500">Slow</div>
          <div className="font-semibold text-slate-200">
            {isLive ? (ch?.splSlowDba ?? 0).toFixed(1) : '--'}
          </div>
        </div>
        <div className="rounded border border-[#18202c] bg-[#080b10] px-1.5 py-1">
          <div className="text-[9px] uppercase text-slate-500">Leq</div>
          <div className="font-semibold text-sky-300">
            {isLive ? (ch?.leqDba ?? smaart.leq15mDba).toFixed(1) : '--'}
          </div>
        </div>
      </div>
    </div>
  );
}
