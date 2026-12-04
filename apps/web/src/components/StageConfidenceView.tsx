import { MonitorOff } from 'lucide-react';
import {
  computeTimerMetrics,
  formatClockMs,
  formatSignedDriftMs,
  type Room,
  type RoomTimerState,
  type ServiceItem,
  type StageMessage,
} from '@all-access/protocol';

interface StageConfidenceViewProps {
  room?: Room;
  timer?: RoomTimerState;
  items: ServiceItem[];
  stageMessage: StageMessage | null;
  nowMs: number;
  readOnly?: boolean;
  onExitStageView?: () => void;
}

export function StageConfidenceView({
  room,
  timer,
  items,
  stageMessage,
  nowMs,
  readOnly = false,
  onExitStageView,
}: StageConfidenceViewProps) {
  const metrics = timer ? computeTimerMetrics(timer, nowMs) : null;
  const activeItem = items.find((i) => i.id === timer?.activeItemId) ?? null;
  const activeIdx = items.findIndex((i) => i.id === timer?.activeItemId);
  const nextItem = activeIdx >= 0 && activeIdx + 1 < items.length ? items[activeIdx + 1] : null;

  const clockColor =
    metrics?.alertLevel === 'overtime'
      ? 'text-red-500 animate-pulse'
      : metrics?.alertLevel === 'critical'
        ? 'text-red-400'
        : metrics?.alertLevel === 'warning'
          ? 'text-amber-400'
          : 'text-emerald-400';

  const wallTime = new Date(nowMs).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const msgStyle =
    stageMessage?.level === 'urgent'
      ? 'border-red-500 bg-red-600/30 text-red-100'
      : stageMessage?.level === 'warn'
        ? 'border-amber-500 bg-amber-500/25 text-amber-100'
        : 'border-sky-500 bg-sky-500/20 text-sky-100';

  return (
    <div className="flex h-screen w-screen flex-col justify-between bg-[#030406] p-6 text-slate-100 select-none">
      {/* Top Status Strip */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {room && (
            <span
              className="h-3.5 w-3.5 rounded-full"
              style={{ backgroundColor: room.color }}
            />
          )}
          <span className="text-lg font-bold uppercase tracking-wider text-slate-200">
            {room?.name ?? 'Stage Confidence'}
          </span>
          <span className="rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-0.5 font-mono text-xs text-slate-400">
            {room?.campus}
          </span>
        </div>

        <div className="flex items-center gap-4">
          {metrics && (
            <span
              className={`rounded border px-3 py-1 font-mono text-sm font-bold tabular-nums ${
                metrics.liveDriftMs > 0
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-sky-500/30 bg-sky-500/10 text-sky-300'
              }`}
            >
              PACE {formatSignedDriftMs(metrics.liveDriftMs)}
            </span>
          )}
          <span className="font-mono text-2xl font-bold tabular-nums text-slate-300">
            {wallTime}
          </span>
          {!readOnly && onExitStageView && (
            <button
              type="button"
              onClick={onExitStageView}
              className="flex items-center gap-1.5 rounded border border-[#232d3d] bg-[#0e131b] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
            >
              <MonitorOff className="h-3.5 w-3.5" /> Console View
            </button>
          )}
        </div>
      </div>

      {/* Stage Message Flash Banner */}
      {stageMessage && (
        <div
          className={`mx-auto w-full max-w-5xl rounded-xl border-2 px-6 py-4 text-center shadow-2xl ${msgStyle} ${
            stageMessage.flash ? 'animate-pulse' : ''
          }`}
        >
          <div className="font-mono text-xs uppercase tracking-widest opacity-80">
            MESSAGE FROM {stageMessage.sentBy}
          </div>
          <div className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {stageMessage.text}
          </div>
        </div>
      )}

      {/* Center Giant Countdown Clock */}
      <div className="my-auto flex flex-col items-center justify-center text-center">
        <div className="flex flex-wrap items-center justify-center gap-3">
          {activeItem?.songKey && (
            <span className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 font-mono text-xl font-bold text-sky-300">
              KEY {activeItem.songKey}
            </span>
          )}
          {activeItem?.bpm && (
            <span className="rounded-lg border border-purple-500/40 bg-purple-500/15 px-3 py-1 font-mono text-xl font-bold text-purple-300">
              {activeItem.bpm} BPM
            </span>
          )}
        </div>

        <div
          className={`mt-3 font-mono font-black leading-none tracking-tight tabular-nums ${clockColor}`}
          style={{ fontSize: 'clamp(5.5rem, 18vw, 14rem)' }}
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
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#111620]">
          <div
            className={`h-full transition-all duration-150 ${
              metrics?.alertLevel === 'overtime'
                ? 'bg-red-600'
                : metrics?.alertLevel === 'critical'
                  ? 'bg-red-500'
                  : metrics?.alertLevel === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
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
