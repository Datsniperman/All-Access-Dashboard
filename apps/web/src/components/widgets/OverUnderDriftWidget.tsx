import {
  computeTimerMetrics,
  formatSignedDriftMs,
  type Room,
  type RoomTimerState,
} from '@all-access/protocol';
import { useSyncedClock } from '../../hooks/useSyncedClock';

interface OverUnderDriftWidgetProps {
  room?: Room;
  timer?: RoomTimerState;
  nowMs?: number;
}

export function OverUnderDriftWidget({
  room,
  timer,
  nowMs,
}: OverUnderDriftWidgetProps) {
  const localNowMs = useSyncedClock(
    undefined,
    timer?.status === 'running' ? 250 : 1000,
    nowMs === undefined,
  );
  const effectiveNow = nowMs ?? localNowMs;

  if (!room || !timer) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-slate-500">
        No room drift data
      </div>
    );
  }

  const metrics = computeTimerMetrics(timer, effectiveNow);
  const driftSec = Math.round(metrics.liveDriftMs / 1000);

  let statusLabel = 'ON SCHEDULE';
  let colorClass = 'text-emerald-400';
  let ringClass = 'border-emerald-500/30 bg-emerald-500/10';

  if (driftSec > 0) {
    statusLabel = 'OVER SCHEDULE';
    colorClass = driftSec >= 120 ? 'text-red-400' : 'text-amber-400';
    ringClass =
      driftSec >= 120
        ? 'border-red-500/40 bg-red-500/10'
        : 'border-amber-500/40 bg-amber-500/10';
  } else if (driftSec < 0) {
    statusLabel = 'UNDER SCHEDULE';
    colorClass = 'text-sky-400';
    ringClass = 'border-sky-500/30 bg-sky-500/10';
  }

  const wallTimeStr = new Date(effectiveNow).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const projectedEndStr = timer.targetEndEpochMs
    ? new Date(timer.targetEndEpochMs + metrics.liveDriftMs).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '--:--';

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-400">
        <span>{room.name}</span>
        <span className="font-mono tabular-nums text-slate-300">{wallTimeStr}</span>
      </div>

      <div
        className={`my-auto flex flex-col items-center justify-center rounded-md border px-3 py-4 ${ringClass}`}
      >
        <div className={`font-mono text-4xl font-bold tracking-tight tabular-nums ${colorClass}`}>
          {formatSignedDriftMs(metrics.liveDriftMs)}
        </div>
        <div className={`mt-1 text-[11px] font-bold tracking-widest ${colorClass}`}>
          {statusLabel}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-[#161e2b] pt-2 font-mono text-[11px] tabular-nums">
        <div className="rounded bg-[#080b10] px-2 py-1.5">
          <div className="text-[10px] uppercase text-slate-500">Logged Drift</div>
          <div className="text-slate-200">{formatSignedDriftMs(timer.cumulativeDriftMs)}</div>
        </div>
        <div className="rounded bg-[#080b10] px-2 py-1.5">
          <div className="text-[10px] uppercase text-slate-500">Proj. End</div>
          <div className="text-slate-200">{projectedEndStr}</div>
        </div>
      </div>
    </div>
  );
}
