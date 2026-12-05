import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Megaphone,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  X,
} from 'lucide-react';
import {
  computeTimerMetrics,
  formatClockMs,
  formatElapsedMs,
  formatSignedDriftMs,
  type ChecklistItem,
  type ProductionAlert,
  type ProPresenterState,
  type Room,
  type RoomTimerState,
  type ServiceItem,
  type StageMessage,
  type TimerAction,
} from '@all-access/protocol';
import { useSyncedClock } from '../hooks/useSyncedClock';

interface ShowCallerViewProps {
  room?: Room;
  timer?: RoomTimerState;
  items: ServiceItem[];
  checklist: ChecklistItem[];
  proPresenter: ProPresenterState;
  stageMessage: StageMessage | null;
  alerts: ProductionAlert[];
  nowMs?: number;
  canOperateShow: boolean;
  onTimerCommand: (roomId: string, action: TimerAction) => void;
  onProPresenterCommand: (action: 'next' | 'prev') => void;
  onOpenStageMessage: () => void;
  onQuickStageFlash: (roomId: string, text: string, level: 'warn' | 'urgent') => void;
  onClearStageMessage: (roomId: string) => void;
}

const QUICK_TIMERS = [
  { label: '5m', ms: 5 * 60_000 },
  { label: '15m', ms: 15 * 60_000 },
  { label: '30m', ms: 30 * 60_000 },
  { label: '45m', ms: 45 * 60_000 },
];

export function ShowCallerView({
  room,
  timer,
  items,
  checklist,
  proPresenter,
  stageMessage,
  alerts,
  nowMs,
  canOperateShow,
  onTimerCommand,
  onProPresenterCommand,
  onOpenStageMessage,
  onQuickStageFlash,
  onClearStageMessage,
}: ShowCallerViewProps) {
  const localNowMs = useSyncedClock(undefined, 250, timer?.status === 'running' && nowMs === undefined);
  const effectiveNow = nowMs ?? localNowMs;

  if (!room || !timer) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
        No room selected for Show Caller view.
      </div>
    );
  }

  const metrics = computeTimerMetrics(timer, effectiveNow);
  const activeIdx = items.findIndex((i) => i.id === timer.activeItemId);
  const activeItem = activeIdx >= 0 ? items[activeIdx] : null;
  const nextItem = activeIdx >= 0 && activeIdx + 1 < items.length ? items[activeIdx + 1] : null;
  const checksDone = checklist.filter((c) => c.completed).length;

  const tone =
    metrics.alertLevel === 'overtime'
      ? { text: 'text-red-400', bar: 'bg-red-500', ring: 'border-red-500/50 bg-red-950/20' }
      : metrics.alertLevel === 'critical'
        ? { text: 'text-rose-400', bar: 'bg-rose-500', ring: 'border-rose-500/40 bg-rose-950/15' }
        : metrics.alertLevel === 'warning'
          ? { text: 'text-amber-300', bar: 'bg-amber-400', ring: 'border-amber-500/40 bg-amber-950/15' }
          : { text: 'text-emerald-300', bar: 'bg-emerald-400', ring: 'border-emerald-500/30 bg-emerald-950/10' };

  return (
    <div className="glass-enter mx-auto grid w-full max-w-[1680px] flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-12">
      {/* Left: Interactive Cue Sheet */}
      <section className="studio-card flex min-h-[420px] flex-col rounded-[24px] p-4 lg:col-span-4">
        <div className="mb-3 flex items-center justify-between border-b border-white/[0.07] pb-2.5">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Live Cue Sheet — {room.name}
            </h2>
            <p className="font-mono text-[10px] text-slate-500">
              {items.length} cues · Click any cue to jump immediately
            </p>
          </div>
          <span
            className={`flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
              checklist.length > 0 && checksDone === checklist.length
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" /> {checksDone}/{checklist.length} READY
          </span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-auto pr-1">
          {items.map((item, idx) => {
            const isActive = item.id === timer.activeItemId;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!canOperateShow}
                onClick={() => onTimerCommand(room.id, { action: 'jump_to_item', itemId: item.id })}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-all disabled:cursor-default ${
                  isActive
                    ? 'border-sky-400/60 bg-sky-500/15 shadow-[0_0_20px_rgba(56,189,248,0.12)]'
                    : 'border-white/[0.06] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-slate-500">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span
                      className={`truncate text-xs font-semibold ${
                        isActive ? 'text-white' : 'text-slate-200'
                      }`}
                    >
                      {item.title}
                    </span>
                  </div>
                  {(item.arrangement || item.notes) && (
                    <div className="mt-0.5 truncate pl-6 text-[10px] text-slate-400">
                      {item.notes || item.arrangement}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px]">
                  {item.songKey && (
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] text-sky-300">
                      {item.songKey}
                    </span>
                  )}
                  <span className="tabular-nums text-slate-300">
                    {formatClockMs(item.plannedDurationSec * 1000)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Center: Show Caller Master Clock & Transport */}
      <section className="studio-card flex flex-col justify-between gap-4 rounded-xl p-5 lg:col-span-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                timer.status === 'running' ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-slate-300">
              {timer.status === 'running' ? 'LIVE ON CUE' : timer.status.toUpperCase()}
            </span>
          </div>
          <div className="font-mono text-xs text-slate-400 tabular-nums">
            PACE:{' '}
            <span className={metrics.liveDriftMs > 0 ? 'font-bold text-amber-300' : 'font-bold text-emerald-300'}>
              {formatSignedDriftMs(metrics.liveDriftMs)}
            </span>
          </div>
        </div>

        {stageMessage?.text && (
          <div
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
              stageMessage.flash ? 'animate-pulse' : ''
            } ${
              stageMessage.level === 'urgent'
                ? 'border-red-500/70 bg-red-950/60 text-red-100'
                : 'border-amber-500/60 bg-amber-950/40 text-amber-100'
            }`}
          >
            <span className="font-semibold">
              STAGE FLASH ({stageMessage.sentBy}): {stageMessage.text}
            </span>
            {canOperateShow && (
              <button
                type="button"
                onClick={() => onClearStageMessage(room.id)}
                className="rounded p-1 hover:bg-black/30"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <div className={`flex flex-col items-center justify-center rounded-2xl border px-4 py-8 ${tone.ring}`}>
          <div className="mb-1 text-center text-sm font-semibold text-slate-200">
            {activeItem ? activeItem.title : 'Standalone Timer'}
          </div>
          <div className={`font-mono text-7xl font-bold tracking-tight tabular-nums sm:text-8xl ${tone.text}`}>
            {formatClockMs(metrics.remainingMs)}
          </div>
          <div className="mt-4 flex w-full max-w-md justify-between font-mono text-xs text-slate-400 tabular-nums">
            <span>ELAPSED {formatElapsedMs(metrics.elapsedMs)}</span>
            <span>PLANNED {formatClockMs(timer.plannedDurationMs)}</span>
          </div>
          <div className="mt-2 h-2 w-full max-w-md overflow-hidden rounded-full bg-black/50">
            <div
              className={`h-full transition-all duration-150 ${tone.bar}`}
              style={{ width: `${Math.round(metrics.progressRatio * 100)}%` }}
            />
          </div>
        </div>

        {/* Tactile Show Transport Deck */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={!canOperateShow}
              onClick={() => onTimerCommand(room.id, { action: 'prev_item' })}
              className="rounded-lg border border-white/10 bg-white/[0.04] p-3 text-slate-200 hover:bg-white/[0.1] disabled:opacity-40"
              title="Previous Cue (←)"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={!canOperateShow}
              onClick={() => onTimerCommand(room.id, { action: 'reset' })}
              className="rounded-lg border border-white/10 bg-white/[0.04] p-3 text-slate-200 hover:bg-white/[0.1] disabled:opacity-40"
              title="Reset Cue"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            {timer.status === 'running' ? (
              <button
                type="button"
                disabled={!canOperateShow}
                onClick={() => onTimerCommand(room.id, { action: 'pause' })}
                className="flex items-center gap-2 rounded-lg bg-amber-500/20 px-5 py-3 text-sm font-bold text-amber-200 ring-1 ring-amber-500/45 hover:bg-amber-500/30 disabled:opacity-40"
              >
                <Pause className="h-4 w-4" /> PAUSE
              </button>
            ) : (
              <button
                type="button"
                disabled={!canOperateShow}
                onClick={() => onTimerCommand(room.id, { action: 'start' })}
                className="flex items-center gap-2 rounded-lg bg-emerald-500/20 px-5 py-3 text-sm font-bold text-emerald-200 ring-1 ring-emerald-500/45 hover:bg-emerald-500/30 disabled:opacity-40"
              >
                <Play className="h-4 w-4" /> START
              </button>
            )}
            <button
              type="button"
              disabled={!canOperateShow}
              onClick={() => onTimerCommand(room.id, { action: 'next_item' })}
              className="flex items-center gap-1.5 rounded-lg bg-sky-500/25 px-5 py-3 text-sm font-bold text-sky-100 ring-1 ring-sky-400/50 hover:bg-sky-500/35 disabled:opacity-40"
            >
              GO NEXT CUE <SkipForward className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3">
            <div className="flex items-center gap-1.5 font-mono text-[11px]">
              <Clock className="h-3.5 w-3.5 text-slate-500" />
              {QUICK_TIMERS.map((qt) => (
                <button
                  key={qt.label}
                  type="button"
                  disabled={!canOperateShow}
                  onClick={() => onTimerCommand(room.id, { action: 'set_duration', durationMs: qt.ms })}
                  className="rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-slate-300 hover:border-sky-400/40 hover:text-sky-200 disabled:opacity-40"
                >
                  {qt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 font-mono text-[11px]">
              <button
                type="button"
                disabled={!canOperateShow}
                onClick={() => onTimerCommand(room.id, { action: 'adjust_ms', deltaMs: -30_000 })}
                className="rounded border border-white/10 bg-white/[0.03] px-2.5 py-1 text-slate-300 hover:bg-white/[0.08] disabled:opacity-40"
              >
                -30s
              </button>
              <button
                type="button"
                disabled={!canOperateShow}
                onClick={() => onTimerCommand(room.id, { action: 'adjust_ms', deltaMs: 60_000 })}
                className="rounded border border-white/10 bg-white/[0.03] px-2.5 py-1 text-slate-300 hover:bg-white/[0.08] disabled:opacity-40"
              >
                +1m
              </button>
            </div>
          </div>
        </div>

        {nextItem && (
          <div className="studio-inset flex items-center justify-between rounded-lg px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 truncate">
              <ChevronRight className="h-4 w-4 text-sky-400" />
              <span className="font-mono text-[10px] uppercase text-slate-500">NEXT UP:</span>
              <span className="truncate font-semibold text-slate-100">{nextItem.title}</span>
            </div>
            <span className="font-mono text-slate-400 tabular-nums">
              {formatClockMs(nextItem.plannedDurationSec * 1000)}
            </span>
          </div>
        )}
      </section>

      {/* Right: ProPresenter, Stage Flash Actions & Telemetry */}
      <section className="flex flex-col gap-4 lg:col-span-3">
        <div className="studio-card rounded-xl p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-purple-300">
              <Sparkles className="h-3.5 w-3.5" /> ProPresenter Live
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {proPresenter.activePresentationName}
            </span>
          </div>
          <div className="studio-inset rounded-lg p-3 text-center text-xs font-semibold text-slate-100">
            {proPresenter.currentSlide?.text ?? 'No Slide Active'}
          </div>
          {canOperateShow && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onProPresenterCommand('prev')}
                className="rounded-lg border border-white/10 bg-white/[0.04] py-1.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08]"
              >
                ← Prev Slide
              </button>
              <button
                type="button"
                onClick={() => onProPresenterCommand('next')}
                className="rounded-lg border border-purple-500/40 bg-purple-500/20 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-500/30"
              >
                Next Slide →
              </button>
            </div>
          )}
        </div>

        <div className="studio-card rounded-xl p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
              <Megaphone className="h-3.5 w-3.5" /> Instant Stage Cues
            </span>
            {canOperateShow && (
              <button
                type="button"
                onClick={onOpenStageMessage}
                className="text-[11px] font-semibold text-sky-300 hover:underline"
              >
                Custom...
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-1.5 text-xs">
            <button
              type="button"
              disabled={!canOperateShow}
              onClick={() => onQuickStageFlash(room.id, 'WRAP UP IN 1:00', 'warn')}
              className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-3 py-2 text-left font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
            >
              Flash: &ldquo;Wrap up in 1:00&rdquo;
            </button>
            <button
              type="button"
              disabled={!canOperateShow}
              onClick={() => onQuickStageFlash(room.id, 'HARD OUT — WRAP NOW', 'urgent')}
              className="rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-2 text-left font-semibold text-red-200 hover:bg-red-500/25 disabled:opacity-40"
            >
              Urgent: &ldquo;Hard Out — Wrap Now&rdquo;
            </button>
          </div>
        </div>

        <div className="studio-card flex-1 rounded-xl p-3.5">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            Active Alerts ({alerts.length})
          </div>
          {alerts.length === 0 ? (
            <div className="studio-inset flex h-24 items-center justify-center rounded-lg text-xs text-emerald-300/80">
              All feeds & RF nominal
            </div>
          ) : (
            <div className="space-y-1.5">
              {alerts.slice(0, 5).map((a) => (
                <div
                  key={a.id}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                    a.severity === 'crit'
                      ? 'border-red-500/50 bg-red-950/35 text-red-200'
                      : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                  }`}
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div>
                    <div className="font-mono text-[9px] font-bold uppercase opacity-75">
                      {a.source}
                    </div>
                    <div>{a.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
