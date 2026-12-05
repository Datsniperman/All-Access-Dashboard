import { ChevronLeft, ChevronRight, Eraser, Link2 } from 'lucide-react';
import type { ProPresenterState } from '@all-access/protocol';

interface ProPresenterWidgetProps {
  state: ProPresenterState;
  onNext: () => void;
  onPrev: () => void;
  onTriggerCue: (cueName: string) => void;
  onToggleAutoTrack: (enabled: boolean) => void;
  onClearLayer?: (layer: 'clear_all' | 'clear_text' | 'clear_media' | 'clear_props') => void;
}

export function ProPresenterWidget({
  state,
  onNext,
  onPrev,
  onTriggerCue,
  onToggleAutoTrack,
  onClearLayer,
}: ProPresenterWidgetProps) {
  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase">
            <span className="rounded bg-purple-500/20 px-1.5 py-0.5 font-bold text-purple-300">
              {state.mode.toUpperCase()}
            </span>
            <span className="truncate text-slate-300">{state.activePresentationName}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleAutoTrack(!state.autoTrackEnabled)}
          className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
            state.autoTrackEnabled
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'border-white/10 bg-white/[0.04] text-slate-400'
          }`}
          title="Auto-track PCO Run of Show & Show Timer on ProPresenter cue changes"
        >
          <Link2 className="h-3 w-3" />
          Auto-Track {state.autoTrackEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Live ProPresenter Countdowns */}
      {state.countdowns && state.countdowns.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {state.countdowns.map((cd) => {
            const mins = Math.floor(Math.abs(cd.remainingSec) / 60);
            const secs = Math.abs(cd.remainingSec) % 60;
            return (
              <span
                key={cd.name}
                className={`rounded-lg border px-2 py-0.5 font-mono text-[10px] tabular-nums ${
                  cd.overrun
                    ? 'border-red-500/50 bg-red-950/50 text-red-200'
                    : 'border-white/10 bg-black/40 text-cyan-200'
                }`}
              >
                {cd.name}: {cd.overrun ? '-' : ''}
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
            );
          })}
        </div>
      )}

      {/* Current & Next Slide Previews */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex flex-col justify-between rounded-xl border border-cyan-500/50 bg-[#05080e] p-2.5">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-cyan-400">
            <span>CURRENT SLIDE</span>
            <span>{state.currentSlide?.groupName ?? ''}</span>
          </div>
          <div className="my-auto whitespace-pre-line text-center text-xs font-semibold text-slate-100">
            {state.currentSlide?.text ?? 'Cleared / Blank'}
          </div>
          <div className="text-right font-mono text-[10px] text-slate-500">
            {state.currentSlide?.label ?? ''}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#04060a] p-2.5">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase text-slate-500">
            <span>NEXT SLIDE</span>
            <span>{state.nextSlide?.groupName ?? ''}</span>
          </div>
          <div className="my-auto whitespace-pre-line text-center text-xs text-slate-400">
            {state.nextSlide?.text ?? 'End of Deck'}
          </div>
          <div className="text-right font-mono text-[10px] text-slate-600">
            {state.nextSlide?.label ?? ''}
          </div>
        </div>
      </div>

      {/* Clear Layers Strip */}
      {onClearLayer && (
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 flex items-center gap-1 font-mono text-[9px] uppercase text-slate-500">
            <Eraser className="h-3 w-3" /> Clear:
          </span>
          {(
            [
              ['clear_all', 'All'],
              ['clear_text', 'Text'],
              ['clear_media', 'Media'],
              ['clear_props', 'Props'],
            ] as const
          ).map(([action, label]) => (
            <button
              key={action}
              type="button"
              onClick={() => onClearLayer(action)}
              className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:border-red-400/50 hover:text-red-200"
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Slide & Cue Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/[0.07] pt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrev}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-200 hover:bg-white/[0.08]"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            type="button"
            onClick={onNext}
            className="flex items-center gap-1 rounded-lg border border-cyan-500/45 bg-cyan-500/20 px-2.5 py-1 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30"
          >
            Next Slide <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <select
          value={state.activeCueName}
          onChange={(e) => onTriggerCue(e.target.value)}
          className="studio-input px-2 py-1 font-mono text-[10px] text-slate-300"
          title="Jump to ProPresenter playlist cue"
        >
          {state.playlistItems.map((pl) => (
            <option key={pl.uuid} value={pl.cueMatch}>
              Cue: {pl.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
