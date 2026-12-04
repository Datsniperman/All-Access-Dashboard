import { useState } from 'react';
import { Radio, RefreshCw, Sliders, Tv, Zap } from 'lucide-react';
import type {
  AutomationRule,
  CompanionState,
  ObsState,
  QsysState,
  VmixState,
} from '@all-access/protocol';

interface ShowControlWidgetProps {
  obs: ObsState;
  vmix: VmixState;
  qsys: QsysState;
  companion: CompanionState;
  rules: AutomationRule[];
  onObsScene: (scene: string) => void;
  onObsToggleStream: () => void;
  onObsToggleRecord: () => void;
  onObsSync: () => void;
  onVmixCut: (input: number) => void;
  onQsysControl: (name: string, value: number) => void;
  onCompanionPress: (page: number, row: number, col: number) => void;
}

export function ShowControlWidget({
  obs,
  vmix,
  qsys,
  companion,
  rules,
  onObsScene,
  onObsToggleStream,
  onObsToggleRecord,
  onObsSync,
  onVmixCut,
  onQsysControl,
  onCompanionPress,
}: ShowControlWidgetProps) {
  const [tab, setTab] = useState<'switcher' | 'qsys' | 'companion' | 'rules'>('switcher');
  const [syncingObs, setSyncingObs] = useState(false);

  const handleSyncObs = () => {
    setSyncingObs(true);
    onObsSync();
    setTimeout(() => setSyncingObs(false), 700);
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap gap-1 border-b border-[#18202c] pb-2 text-[11px]">
        <button
          type="button"
          onClick={() => setTab('switcher')}
          className={`flex items-center gap-1 rounded px-2 py-1 font-medium ${
            tab === 'switcher' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:bg-[#111620]'
          }`}
        >
          <Tv className="h-3 w-3" /> OBS / vMix
        </button>
        <button
          type="button"
          onClick={() => setTab('qsys')}
          className={`flex items-center gap-1 rounded px-2 py-1 font-medium ${
            tab === 'qsys' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:bg-[#111620]'
          }`}
        >
          <Sliders className="h-3 w-3" /> Q-SYS / DSP
        </button>
        <button
          type="button"
          onClick={() => setTab('companion')}
          className={`flex items-center gap-1 rounded px-2 py-1 font-medium ${
            tab === 'companion' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:bg-[#111620]'
          }`}
        >
          <Radio className="h-3 w-3" /> Companion
        </button>
        <button
          type="button"
          onClick={() => setTab('rules')}
          className={`flex items-center gap-1 rounded px-2 py-1 font-medium ${
            tab === 'rules' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:bg-[#111620]'
          }`}
        >
          <Zap className="h-3 w-3" /> Rules ({rules.length})
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {tab === 'switcher' && (
          <div className="flex flex-col gap-2.5">
            <div className="rounded border border-[#18202c] bg-[#080b10] p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-200">
                    OBS Studio
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                      obs.connected
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-700/40 text-slate-400'
                    }`}
                  >
                    {obs.connected ? `LIVE · ${obs.fps} FPS` : 'STANDBY'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 font-mono text-[10px]">
                  <button
                    type="button"
                    onClick={handleSyncObs}
                    className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-sky-200 hover:bg-sky-500/25"
                    title="Sync scenes, stream & record state from OBS WebSocket"
                  >
                    <RefreshCw className={`h-3 w-3 ${syncingObs ? 'animate-spin' : ''}`} /> Sync OBS
                  </button>
                  <button
                    type="button"
                    onClick={onObsToggleStream}
                    className={`rounded px-2 py-0.5 font-bold ${
                      obs.streaming
                        ? 'bg-red-500/25 text-red-300 ring-1 ring-red-500/50'
                        : 'bg-[#111620] text-slate-400'
                    }`}
                  >
                    {obs.streaming ? 'STREAM LIVE' : 'STREAM OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={onObsToggleRecord}
                    className={`rounded px-2 py-0.5 font-bold ${
                      obs.recording
                        ? 'bg-amber-500/25 text-amber-300 ring-1 ring-amber-500/50'
                        : 'bg-[#111620] text-slate-400'
                    }`}
                  >
                    {obs.recording ? 'REC ON' : 'REC OFF'}
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {obs.scenes.map((scene) => (
                  <button
                    key={scene}
                    type="button"
                    onClick={() => onObsScene(scene)}
                    className={`rounded border px-2 py-1 text-[11px] ${
                      obs.programScene === scene
                        ? 'border-red-500/60 bg-red-500/20 font-semibold text-red-200'
                        : 'border-[#1e2633] bg-[#0e131b] text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {scene}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded border border-[#18202c] bg-[#080b10] p-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-200">vMix Switcher</span>
                <span className="font-mono text-[10px] text-slate-400">
                  PGM IN #{vmix.activeInput}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {vmix.inputs.map((inp) => (
                  <button
                    key={inp.number}
                    type="button"
                    onClick={() => onVmixCut(inp.number)}
                    className={`truncate rounded border px-2 py-1 text-left text-[11px] ${
                      vmix.activeInput === inp.number
                        ? 'border-emerald-500/60 bg-emerald-500/20 font-semibold text-emerald-200'
                        : 'border-[#1e2633] bg-[#0e131b] text-slate-300'
                    }`}
                  >
                    {inp.number}. {inp.title}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'qsys' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
              <span>{qsys.designName}</span>
              <span>{qsys.mode.toUpperCase()}</span>
            </div>
            {qsys.controls.map((ctrl) => (
              <div
                key={ctrl.name}
                className="flex items-center justify-between gap-3 rounded border border-[#18202c] bg-[#080b10] px-2.5 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-200">{ctrl.name}</div>
                  <div className="font-mono text-[10px] text-sky-400">{ctrl.stringValue}</div>
                </div>
                {ctrl.type === 'gain' ? (
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={ctrl.value}
                    onChange={(e) => onQsysControl(ctrl.name, Number(e.target.value))}
                    className="w-28 accent-sky-400"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onQsysControl(ctrl.name, ctrl.value >= 0.5 ? 0 : 1)}
                    className={`rounded border px-2.5 py-1 font-mono text-[10px] font-bold ${
                      ctrl.value >= 0.5
                        ? 'border-red-500/50 bg-red-500/20 text-red-200'
                        : 'border-[#232d3d] bg-[#111620] text-slate-300'
                    }`}
                  >
                    {ctrl.type === 'mute' ? (ctrl.value >= 0.5 ? 'MUTED' : 'MUTE') : 'RECALL'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'companion' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between font-mono text-[10px] text-slate-400">
              <span>Bitfocus Companion ({companion.host}:{companion.port})</span>
              <span>Last: {companion.lastPressedButton ?? 'None'}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {companion.buttons.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onCompanionPress(btn.page, btn.row, btn.col)}
                  className="flex flex-col items-start justify-between rounded-md border border-[#232d3d] bg-[#080b10] p-3 text-left hover:border-sky-400/50 active:scale-[0.98]"
                >
                  <span className="font-mono text-[10px] text-slate-500">BANK {btn.id}</span>
                  <span className="mt-1 text-xs font-bold" style={{ color: btn.color }}>
                    {btn.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'rules' && (
          <div className="flex flex-col gap-1.5">
            {rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between gap-2 rounded border border-[#18202c] bg-[#080b10] px-2.5 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-slate-200">{r.name}</div>
                  <div className="font-mono text-[10px] text-slate-400">
                    IF {r.triggerType} == &quot;{r.triggerMatch}&quot; → {r.actionType}
                  </div>
                </div>
                <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                  {r.lastFiredAt ? 'FIRED' : 'ARMED'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
