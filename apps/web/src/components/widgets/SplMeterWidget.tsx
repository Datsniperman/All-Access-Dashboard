import type { AudioMetersFrame, SmaartTelemetry } from '@all-access/protocol';

interface SplMeterWidgetProps {
  meters: AudioMetersFrame;
  smaart: SmaartTelemetry;
  onToggleSimulation: (enabled: boolean) => void;
}

export function SplMeterWidget({ meters, smaart, onToggleSimulation }: SplMeterWidgetProps) {
  const ch = meters.channels[0];
  const dba = ch ? ch.splDba : smaart.connected ? smaart.splDba : 0;
  const dbc = ch ? ch.splDbc : smaart.connected ? smaart.splDbc : 0;
  const slow = ch ? ch.splSlowDba : 0;
  const leq = ch ? ch.leqDba : smaart.connected ? smaart.leq15mDba : 0;

  const isLive = Boolean(ch) || smaart.connected;
  const alertColor =
    dba >= 102
      ? 'text-red-400 border-red-500/50 bg-red-500/10'
      : dba >= 97
        ? 'text-amber-400 border-amber-500/40 bg-amber-500/10'
        : 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';

  const barPct = Math.max(0, Math.min(100, ((dba - 50) / 60) * 100));

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between text-[10px] font-mono uppercase text-slate-400">
        <span>
          SRC: {ch ? meters.activeDeviceName : smaart.connected ? 'Smaart API' : 'No Signal'}
        </span>
        {!ch && (
          <button
            type="button"
            onClick={() => onToggleSimulation(true)}
            className="rounded border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-200 hover:bg-sky-500/25"
          >
            Test SPL
          </button>
        )}
      </div>

      <div className={`my-auto flex flex-col items-center justify-center rounded-md border px-3 py-3 ${isLive ? alertColor : 'border-[#1e2633] bg-[#080b10] text-slate-500'}`}>
        <div className="font-mono text-5xl font-bold tracking-tight tabular-nums">
          {isLive ? dba.toFixed(1) : '--.-'}
        </div>
        <div className="mt-0.5 font-mono text-[11px] font-semibold tracking-widest">
          dBA FAST
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#151c27]">
          <div
            className={`h-full transition-all duration-100 ${
              dba >= 102 ? 'bg-red-500' : dba >= 97 ? 'bg-amber-400' : 'bg-emerald-500'
            }`}
            style={{ width: `${isLive ? barPct : 0}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 font-mono text-[11px] tabular-nums">
        <div className="rounded border border-[#18202c] bg-[#080b10] px-2 py-1.5">
          <div className="text-[9px] uppercase text-slate-500">dBC</div>
          <div className="font-semibold text-slate-200">{isLive ? dbc.toFixed(1) : '--'}</div>
        </div>
        <div className="rounded border border-[#18202c] bg-[#080b10] px-2 py-1.5">
          <div className="text-[9px] uppercase text-slate-500">dBA Slow</div>
          <div className="font-semibold text-slate-200">{isLive ? slow.toFixed(1) : '--'}</div>
        </div>
        <div className="rounded border border-[#18202c] bg-[#080b10] px-2 py-1.5">
          <div className="text-[9px] uppercase text-slate-500">Leq</div>
          <div className="font-semibold text-sky-300">{isLive ? leq.toFixed(1) : '--'}</div>
        </div>
      </div>
    </div>
  );
}
