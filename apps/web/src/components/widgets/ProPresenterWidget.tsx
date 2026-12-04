import { ChevronLeft, ChevronRight, Link2 } from 'lucide-react';
import type { ProPresenterState } from '@all-access/protocol';

interface ProPresenterWidgetProps {
  state: ProPresenterState;
  onNext: () => void;
  onPrev: () => void;
  onTriggerCue: (cueName: string) => void;
  onToggleAutoTrack: (enabled: boolean) => void;
}

export function ProPresenterWidget({
  state,
  onNext,
  onPrev,
  onTriggerCue,
  onToggleAutoTrack,
}: ProPresenterWidgetProps) {
  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase">
            <span className="rounded bg-purple-500/20 px-1.5 py-0.5 font-bold text-purple-300">
              {state.mode.toUpperCase()}
            </span>
            <span className="truncate text-slate-400">{state.activePresentationName}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleAutoTrack(!state.autoTrackEnabled)}
          className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold ${
            state.autoTrackEnabled
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : 'border-[#1e2633] bg-[#0e131b] text-slate-400'
          }`}
          title="Auto-track PCO Run of Show & Show Timer on ProPresenter cue changes"
        >
          <Link2 className="h-3 w-3" />
          Auto-Track {state.autoTrackEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Current & Next Slide Previews */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="flex flex-col justify-between rounded border border-sky-500/50 bg-[#070b12] p-2.5">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-sky-400">
            <span>CURRENT SLIDE</span>
            <span>{state.currentSlide?.groupName ?? ''}</span>
          </div>
          <div className="my-auto whitespace-pre-line text-center text-xs font-semibold text-slate-100">
            {state.currentSlide?.text ?? 'No Slide Active'}
          </div>
          <div className="text-right font-mono text-[10px] text-slate-500">
            {state.currentSlide?.label ?? ''}
          </div>
        </div>

        <div className="flex flex-col justify-between rounded border border-[#1e2633] bg-[#06080c] p-2.5">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-slate-500">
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

      {/* Slide & Cue Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[#161e2b] pt-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrev}
            className="flex items-center gap-1 rounded border border-[#232d3d] bg-[#111620] px-2 py-1 text-xs text-slate-200 hover:bg-[#1a2230]"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <button
            type="button"
            onClick={onNext}
            className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
          >
            Next Slide <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <select
          value={state.activeCueName}
          onChange={(e) => onTriggerCue(e.target.value)}
          className="rounded border border-[#1e2633] bg-[#0e131b] px-2 py-1 font-mono text-[10px] text-slate-300"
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
