import { MonitorOff } from 'lucide-react';
import {
  computeTimerMetrics,
  formatClockMs,
  formatSignedDriftMs,
  type ChildCallAlert,
  type Room,
  type RoomTimerState,
  type ServiceItem,
  type StageMessage,
} from '@all-access/protocol';
import { useSyncedClock } from '../hooks/useSyncedClock';
import { LiquidBackdrop } from './LiquidBackdrop';

interface StageConfidenceViewProps {
  room?: Room;
  timer?: RoomTimerState;
  items: ServiceItem[];
  stageMessage: StageMessage | null;
  childCall?: ChildCallAlert | null;
  nowMs?: number;
  readOnly?: boolean;
  onExitStageView?: () => void;
}

export function StageConfidenceView({
  room,
  timer,
  items,
  stageMessage,
  childCall,
  nowMs,
  readOnly = false,
  onExitStageView,
}: StageConfidenceViewProps) {
  const localNowMs = useSyncedClock(
    undefined,
    timer?.status === 'running' ? 250 : 1000,
    nowMs === undefined,
  );
  const effectiveNow = nowMs ?? localNowMs;
  const metrics = timer ? computeTimerMetrics(timer, effectiveNow) : null;
  const activeItem = items.find((i) => i.id === timer?.activeItemId) ?? null;
  const activeIdx = items.findIndex((i) => i.id === timer?.activeItemId);
  const nextItem = activeIdx >= 0 && activeIdx + 1 < items.length ? items[activeIdx + 1] : null;

  const clockColor =
    metrics?.alertLevel === 'overtime'
      ? 'text-red-500 animate-pulse drop-shadow-[0_0_32px_rgba(239,68,68,0.4)]'
      : metrics?.alertLevel === 'critical'
        ? 'text-rose-400 drop-shadow-[0_0_24px_rgba(244,63,94,0.3)]'
        : metrics?.alertLevel === 'warning'
          ? 'text-amber-300 drop-shadow-[0_0_24px_rgba(252,211,77,0.22)]'
          : 'text-emerald-400 drop-shadow-[0_0_28px_rgba(52,211,153,0.2)]';

  const wallTime = new Date(effectiveNow).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const msgStyle =
    stageMessage?.level === 'urgent'
      ? 'border-red-500 bg-red-600/30 text-red-50 shadow-[0_0_40px_rgba(239,68,68,0.35)]'
      : stageMessage?.level === 'warn'
        ? 'border-amber-400 bg-amber-500/25 text-amber-50 shadow-[0_0_30px_rgba(245,158,11,0.25)]'
        : 'border-sky-400 bg-sky-500/20 text-sky-50';

  return (
    <div className="relative flex h-screen w-screen flex-col justify-between overflow-hidden p-6 text-slate-100 select-none">
      <LiquidBackdrop />
      {/* Top Status Strip */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {room && (
            <span
              className="h-3.5 w-3.5 rounded-full shadow-lg"
              style={{ backgroundColor: room.color }}
            />
          )}
          <span className="text-lg font-bold uppercase tracking-wider text-slate-200">
            {room?.name ?? 'Stage Confidence'}
          </span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-0.5 font-mono text-xs text-slate-400">
            {room?.campus}
          </span>
        </div>

        <div className="flex items-center gap-4">
          {childCall && (
            <span className="rounded-xl border border-amber-400/70 bg-amber-500/25 px-3.5 py-1 font-mono text-sm font-black text-amber-100">
              PARENT #{childCall.code}
            </span>
          )}
          {metrics && (
            <span
              className={`rounded-full border px-3.5 py-1 font-mono text-sm font-bold tabular-nums ${
                metrics.liveDriftMs > 0
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-sky-500/30 bg-sky-500/10 text-sky-300'
              }`}
            >
              PACE {formatSignedDriftMs(metrics.liveDriftMs)}
            </span>
          )}
          <span className="font-mono text-2xl font-bold tabular-nums text-slate-200">
            {wallTime}
          </span>
          {!readOnly && onExitStageView && (
            <button
              type="button"
              onClick={onExitStageView}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.1]"
            >
              <MonitorOff className="h-3.5 w-3.5" /> Exit Stage View
            </button>
          )}
        </div>
      </div>

      {/* Stage Message Flash Banner */}
      {stageMessage && (
        <div
          className={`mx-auto w-full max-w-5xl rounded-2xl border-2 px-6 py-4 text-center ${msgStyle} ${
            stageMessage.flash ? 'animate-pulse' : ''
          }`}
        >
          <div className="font-mono text-xs uppercase tracking-widest opacity-80">
            MESSAGE FROM {stageMessage.sentBy}
          </div>
          <div className="mt-1 text-3xl font-extrabold tracking-tight sm:text-5xl">
            {stageMessage.text}
          </div>
        </div>
      )}

      {/* Center Giant Countdown Clock */}
      <div className="my-auto flex flex-col items-center justify-center text-center">
        <div className="flex flex-wrap items-center justify-center gap-3">
          {activeItem?.songKey && (
            <span className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-1 font-mono text-xl font-bold text-sky-300">
              KEY {activeItem.songKey}
            </span>
          )}
          {activeItem?.bpm && (
            <span className="rounded-xl border border-purple-400/40 bg-purple-500/15 px-3.5 py-1 font-mono text-xl font-bold text-purple-300">
              {activeItem.bpm} BPM
            </span>
          )}
        </div>

        <div
          className={`mt-3 font-mono font-black leading-none tracking-tight tabular-nums ${clockColor}`}
          style={{ fontSize: 'clamp(5.5rem, 19vw, 15rem)' }}
        >
          {metrics ? formatClockMs(metrics.remainingMs) : '00:00'}
        </div>

        <h1 className="mt-4 max-w-4xl truncate text-3xl font-bold text-slate-100 sm:text-5xl">
          {activeItem ? activeItem.title : 'Standby'}
        </h1>

        {activeItem?.notes && (
          <p className="mt-2 max-w-3xl truncate text-lg text-slate-400">{activeItem.notes}</p>
        )}
      </div>

      {/* Bottom Progress & Next Cue */}
      <div className="space-y-3">
        <div className="h-3 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className={`h-full transition-all duration-150 ${
              metrics?.alertLevel === 'overtime'
                ? 'bg-red-500'
                : metrics?.alertLevel === 'critical'
                  ? 'bg-rose-500'
                  : metrics?.alertLevel === 'warning'
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
            }`}
            style={{ width: `${Math.round((metrics?.progressRatio ?? 0) * 100)}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-base text-slate-400">
          <span>
            NEXT UP:{' '}
            <strong className="text-slate-100">
              {nextItem ? nextItem.title : 'End of Service'}
            </strong>
          </span>
          {nextItem && (
            <span className="font-mono tabular-nums text-slate-300">
              {formatClockMs(nextItem.plannedDurationSec * 1000)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
