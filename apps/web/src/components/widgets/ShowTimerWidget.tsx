import { useState } from 'react';
import {
  Megaphone,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  computeTimerMetrics,
  formatClockMs,
  formatElapsedMs,
  type Room,
  type RoomTimerState,
  type ServiceItem,
  type StageMessage,
  type TimerAction,
  type TimerAlertLevel,
} from '@all-access/protocol';
import { useSyncedClock } from '../../hooks/useSyncedClock';

interface ShowTimerWidgetProps {
  room?: Room;
  timer?: RoomTimerState;
  items: ServiceItem[];
  nowMs?: number;
  stageMessage?: StageMessage | null;
  canOperate?: boolean;
  onCommand: (roomId: string, action: TimerAction) => void;
  onOpenStageMessage?: () => void;
  onClearStageMessage?: (roomId: string) => void;
}

const ALERT_STYLES: Record<
  TimerAlertLevel,
  { text: string; bar: string; badge: string; label: string }
> = {
  normal: {
    text: 'text-emerald-400',
    bar: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    label: 'ON CUE',
  },
  warning: {
    text: 'text-amber-400',
    bar: 'bg-amber-500',
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    label: 'WARN',
  },
  critical: {
    text: 'text-red-400',
    bar: 'bg-red-500',
    badge: 'bg-red-500/20 text-red-300 border-red-500/40',
    label: 'WRAP',
  },
  overtime: {
    text: 'text-red-500',
    bar: 'bg-red-600',
    badge: 'bg-red-600/25 text-red-200 border-red-500/60 animate-pulse',
    label: 'OVER TIME',
  },
};

export function ShowTimerWidget({
  room,
  timer,
  items,
  nowMs,
  stageMessage,
  canOperate = true,
  onCommand,
  onOpenStageMessage,
  onClearStageMessage,
}: ShowTimerWidgetProps) {
  const [showThresholds, setShowThresholds] = useState(false);
  const localNowMs = useSyncedClock(undefined, 250, timer?.status === 'running' && nowMs === undefined);
  const effectiveNow = nowMs ?? localNowMs;

  if (!room || !timer) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-slate-500">
        No room timer bound
      </div>
    );
  }

  const metrics = computeTimerMetrics(timer, effectiveNow);
  const activeItem = items.find((i) => i.id === timer.activeItemId) ?? null;
  const activeIndex = items.findIndex((i) => i.id === timer.activeItemId);
  const nextItem = activeIndex >= 0 && activeIndex + 1 < items.length ? items[activeIndex + 1] : null;
  const style = ALERT_STYLES[metrics.alertLevel];

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      {/* Top Meta Row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${style.badge}`}>
              {style.label}
            </span>
            <span className="text-[11px] uppercase tracking-wider text-slate-400">
              {timer.status === 'running' ? 'LIVE' : timer.status.toUpperCase()}
            </span>
            {activeItem?.songKey && (
              <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                KEY {activeItem.songKey}
              </span>
            )}
            {activeItem?.bpm && (
              <span className="rounded bg-purple-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-purple-300">
                {activeItem.bpm} BPM
              </span>
            )}
          </div>
          <h3 className="mt-1 truncate text-base font-semibold text-slate-100">
            {activeItem ? activeItem.title : 'No Active Cue'}
          </h3>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {onOpenStageMessage && (
            <button
              type="button"
              disabled={!canOperate}
              onClick={onOpenStageMessage}
              className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-medium text-sky-300 hover:border-sky-500/40 hover:bg-sky-500/10 disabled:opacity-40"
              title="Send flash or info message to stage confidence view"
            >
              <Megaphone className="h-3 w-3" /> Stage Msg
            </button>
          )}
          <button
            type="button"
            disabled={!canOperate}
            onClick={() => setShowThresholds((v) => !v)}
            className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-400 hover:border-slate-500 hover:text-slate-100 disabled:opacity-40"
            title="Configure alert thresholds"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {stageMessage && stageMessage.text.trim().length > 0 && (
        <div
          className={`flex items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs ${
            stageMessage.flash ? 'animate-pulse' : ''
          } ${
            stageMessage.level === 'urgent'
              ? 'border-red-500/70 bg-red-950/60 text-red-100'
              : stageMessage.level === 'warn'
                ? 'border-amber-500/60 bg-amber-950/50 text-amber-100'
                : 'border-sky-500/50 bg-sky-950/40 text-sky-100'
          }`}
        >
          <div className="min-w-0">
            <span className="mr-1.5 font-mono text-[10px] font-bold uppercase opacity-80">
              STAGE ({stageMessage.sentBy}):
            </span>
            <span className="font-semibold">{stageMessage.text}</span>
          </div>
          {onClearStageMessage && (
            <button
              type="button"
              onClick={() => onClearStageMessage(room.id)}
              className="shrink-0 rounded p-0.5 text-slate-300 hover:bg-black/30 hover:text-white"
              title="Clear stage message"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {showThresholds && (
        <div className="flex flex-wrap items-center gap-3 rounded border border-[#1e2633] bg-[#080b10] px-2.5 py-2 text-[11px]">
          <label className="flex items-center gap-1.5 text-amber-300">
            Warn (s):
            <input
              type="number"
              min={5}
              max={600}
              value={timer.warnThresholdSec}
              onChange={(e) =>
                onCommand(room.id, {
                  action: 'update_thresholds',
                  warnThresholdSec: Number(e.target.value) || 60,
                  criticalThresholdSec: timer.criticalThresholdSec,
                })
              }
              className="w-14 rounded border border-[#263142] bg-[#0e131b] px-1.5 py-0.5 font-mono text-slate-100"
            />
          </label>
          <label className="flex items-center gap-1.5 text-red-300">
            Critical (s):
            <input
              type="number"
              min={0}
              max={300}
              value={timer.criticalThresholdSec}
              onChange={(e) =>
                onCommand(room.id, {
                  action: 'update_thresholds',
                  warnThresholdSec: timer.warnThresholdSec,
                  criticalThresholdSec: Number(e.target.value) || 15,
                })
              }
              className="w-14 rounded border border-[#263142] bg-[#0e131b] px-1.5 py-0.5 font-mono text-slate-100"
            />
          </label>
        </div>
      )}

      {/* Primary Giant Countdown */}
      <div className="studio-inset my-auto flex flex-col items-center justify-center rounded-xl px-4 py-3">
        <div
          className={`font-mono text-5xl font-bold tracking-tight tabular-nums sm:text-6xl ${style.text}`}
        >
          {formatClockMs(metrics.remainingMs)}
        </div>
        <div className="mt-2 flex w-full items-center justify-between font-mono text-[11px] tabular-nums text-slate-400">
          <span>ELAPSED {formatElapsedMs(metrics.elapsedMs)}</span>
          <span>PLANNED {formatClockMs(timer.plannedDurationMs)}</span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className={`meter-bar-gpu h-full w-full ${style.bar}`}
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, metrics.progressRatio))})` }}
          />
        </div>
      </div>

      {/* Transport & Nudges */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {timer.status === 'running' ? (
            <button
              type="button"
              disabled={!canOperate}
              onClick={() => onCommand(room.id, { action: 'pause' })}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-200 ring-1 ring-amber-500/40 hover:bg-amber-500/30 disabled:opacity-40"
            >
              <Pause className="h-3.5 w-3.5" /> Pause
            </button>
          ) : (
            <button
              type="button"
              disabled={!canOperate}
              onClick={() => onCommand(room.id, { action: 'start' })}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30 disabled:opacity-40"
            >
              <Play className="h-3.5 w-3.5" /> Start
            </button>
          )}

          <button
            type="button"
            disabled={!canOperate}
            onClick={() => onCommand(room.id, { action: 'reset' })}
            className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-300 hover:bg-white/[0.1] disabled:opacity-40"
            title="Reset item timer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!canOperate}
            onClick={() => onCommand(room.id, { action: 'prev_item' })}
            className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-300 hover:bg-white/[0.1] disabled:opacity-40"
            title="Previous cue"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!canOperate}
            onClick={() => onCommand(room.id, { action: 'next_item' })}
            className="flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/20 px-2.5 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 disabled:opacity-40"
            title="Advance to next item & log drift"
          >
            Next <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 font-mono text-[11px]">
          {[5, 15, 30].map((mins) => (
            <button
              key={mins}
              type="button"
              disabled={!canOperate}
              onClick={() => onCommand(room.id, { action: 'set_duration', durationMs: mins * 60_000 })}
              className="hidden rounded-lg border border-white/10 bg-white/[0.03] px-1.5 py-1 text-[10px] text-slate-400 hover:border-sky-500/40 hover:text-sky-200 disabled:opacity-40 sm:inline-block"
              title={`Quick ${mins} minute timer`}
            >
              {mins}m
            </button>
          ))}
          <button
            type="button"
            disabled={!canOperate}
            onClick={() => onCommand(room.id, { action: 'adjust_ms', deltaMs: -30_000 })}
            className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-slate-300 hover:bg-white/[0.1] disabled:opacity-40"
          >
            -30s
          </button>
          <button
            type="button"
            disabled={!canOperate}
            onClick={() => onCommand(room.id, { action: 'adjust_ms', deltaMs: 60_000 })}
            className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-slate-300 hover:bg-white/[0.1] disabled:opacity-40"
          >
            +1m
          </button>
        </div>
      </div>

      {nextItem && (
        <div className="flex items-center justify-between border-t border-[#161e2b] pt-1.5 text-[11px] text-slate-400">
          <span className="truncate">
            NEXT: <span className="font-medium text-slate-200">{nextItem.title}</span>
          </span>
          <span className="shrink-0 font-mono tabular-nums text-slate-500">
            {formatClockMs(nextItem.plannedDurationSec * 1000)}
          </span>
        </div>
      )}
    </div>
  );
}
