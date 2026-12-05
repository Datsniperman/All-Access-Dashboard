import { Sliders, Sparkles, Users } from 'lucide-react';
import type { ConsoleMirrorState, ConsoleModel } from '@all-access/protocol';

interface ConsoleMirrorWidgetProps {
  state: ConsoleMirrorState;
  canOperate?: boolean;
  onSetModel: (model: ConsoleModel) => void;
  onSetFader: (ch: number, faderDb: number) => void;
  onToggleMute: (ch: number) => void;
  onToggleSolo: (ch: number) => void;
  onToggleAutomixHold: () => void;
  onPushPcoNames: () => void;
}

const CONSOLE_MODELS: Array<{ id: ConsoleModel; label: string }> = [
  { id: 'x32', label: 'Behringer X32' },
  { id: 'm32', label: 'Midas M32' },
  { id: 'sq', label: 'Allen & Heath SQ' },
  { id: 'avantis', label: 'A&H Avantis' },
  { id: 'dlive', label: 'A&H dLive' },
  { id: 'simulator', label: 'Desk Sim' },
];

export function ConsoleMirrorWidget({
  state,
  canOperate = true,
  onSetModel,
  onSetFader,
  onToggleMute,
  onToggleSolo,
  onToggleAutomixHold,
  onPushPcoNames,
}: ConsoleMirrorWidgetProps) {
  return (
    <div className="flex h-full flex-col gap-3">
      {/* Desk Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-cyan-400" />
          <select
            disabled={!canOperate}
            value={state.model}
            onChange={(e) => onSetModel(e.target.value as ConsoleModel)}
            className="studio-input px-2.5 py-1 text-xs font-semibold text-cyan-200 disabled:opacity-50"
          >
            {CONSOLE_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <span className="hidden font-mono text-[10px] text-slate-400 sm:inline">
            {state.host}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!canOperate}
            onClick={onPushPcoNames}
            className="touch-chip flex min-h-[34px] items-center gap-1 rounded-xl border border-cyan-500/40 bg-cyan-500/15 px-2.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40"
            title="Sync channel scribble strip names from PCO & Stage Gear roster"
          >
            <Users className="h-3.5 w-3.5" />
            Push Mic Names
          </button>

          <button
            type="button"
            disabled={!canOperate}
            onClick={onToggleAutomixHold}
            className={`touch-chip flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold disabled:opacity-40 ${
              state.automixHold
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                : 'border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
            }`}
            title="Hold speech/band automix safely when stepping away from FOH"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Automix Hold {state.automixHold ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Horizontal Touch Fader Bank */}
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12">
        {state.channels.map((strip) => (
          <div
            key={strip.ch}
            className={`studio-inset flex flex-col items-center justify-between gap-2 rounded-2xl border p-2 ${
              strip.muted
                ? 'border-red-500/25 opacity-75'
                : 'border-white/[0.07]'
            }`}
          >
            <div className="w-full text-center">
              <div className="font-mono text-[9px] text-slate-500">CH {strip.ch}</div>
              <div
                className="mt-0.5 truncate rounded-md px-1 py-0.5 font-mono text-[10px] font-bold text-slate-100"
                style={{ backgroundColor: `${strip.color}22`, borderBottom: `2px solid ${strip.color}` }}
                title={strip.label}
              >
                {strip.label}
              </div>
            </div>

            {/* dB Readout + Compact Meter Bar + Range Fader */}
            <div className="flex w-full flex-col items-center gap-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="meter-bar-gpu h-full rounded-full bg-emerald-400"
                  style={{ transform: `scaleX(${Math.max(0.03, strip.meterLevel)})` }}
                />
              </div>
              <input
                type="range"
                min={-60}
                max={10}
                step={0.5}
                disabled={!canOperate}
                value={strip.faderDb}
                onChange={(e) => onSetFader(strip.ch, Number(e.target.value))}
                className="w-full accent-cyan-400 disabled:opacity-50"
                title={`Channel ${strip.ch} Fader: ${strip.faderDb} dB`}
              />
              <span className="font-mono text-[10px] font-bold tabular-nums text-slate-300">
                {strip.faderDb > 0 ? `+${strip.faderDb.toFixed(1)}` : strip.faderDb.toFixed(1)} dB
              </span>
            </div>

            {/* Mute & Solo Buttons */}
            <div className="grid w-full grid-cols-2 gap-1">
              <button
                type="button"
                disabled={!canOperate}
                onClick={() => onToggleMute(strip.ch)}
                className={`min-h-[32px] rounded-lg font-mono text-[10px] font-bold transition-colors ${
                  strip.muted
                    ? 'bg-red-500/35 text-red-100 ring-1 ring-red-400/60'
                    : 'bg-white/[0.05] text-slate-400 hover:text-white'
                }`}
              >
                MUTE
              </button>
              <button
                type="button"
                disabled={!canOperate}
                onClick={() => onToggleSolo(strip.ch)}
                className={`min-h-[32px] rounded-lg font-mono text-[10px] font-bold transition-colors ${
                  strip.solo
                    ? 'bg-amber-500/35 text-amber-100 ring-1 ring-amber-400/60'
                    : 'bg-white/[0.05] text-slate-400 hover:text-white'
                }`}
              >
                SOLO
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
