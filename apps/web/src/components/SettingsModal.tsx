import { useState } from 'react';
import { Plus, Settings, Sparkles, Trash2, X } from 'lucide-react';
import type { AudioRouteConfig, AutomationRule, SystemSnapshot } from '@all-access/protocol';
import { INTEGRATION_GUIDES } from '../data/setupGuides';
import { IntegrationConfigCard } from './IntegrationConfigCard';

interface SettingsModalProps {
  snapshot: SystemSnapshot;
  onSaveAudioRoute: (route: AudioRouteConfig) => void;
  onRefreshAudio: () => void;
  onOpenWizard: () => void;
  onClose: () => void;
}

export function SettingsModal({
  snapshot,
  onSaveAudioRoute,
  onRefreshAudio,
  onOpenWizard,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<'rooms' | 'audio' | 'show' | 'broadcast' | 'rules'>('show');
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCampus, setNewRoomCampus] = useState('Central Campus');
  const [newRoomColor, setNewRoomColor] = useState('#38bdf8');
  const [ruleName, setRuleName] = useState('');
  const [ruleMatch, setRuleMatch] = useState('song');
  const [ruleOscAddr, setRuleOscAddr] = useState('/lighting/cue/go');

  const cfgByProvider = new Map(snapshot.integrationConfigs.map((c) => [c.provider, c]));

  const addRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newRoomName.trim(),
        campus: newRoomCampus.trim() || 'Main',
        color: newRoomColor,
      }),
    });
    setNewRoomName('');
  };

  const deleteRoom = async (id: string) => {
    await fetch(`/api/rooms/${encodeURIComponent(id)}`, { method: 'DELETE' });
  };

  const addRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    const rule: AutomationRule = {
      id: `rule-${Date.now()}`,
      name: ruleName.trim(),
      enabled: true,
      triggerType: 'item.transition',
      triggerMatch: ruleMatch.trim() || '*',
      actionType: 'osc.send',
      actionConfig: { host: '127.0.0.1', port: 9000, address: ruleOscAddr.trim(), args: [1] },
      lastFiredAt: null,
    };
    await fetch('/api/automation/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rule),
    });
    setRuleName('');
  };

  const deleteRule = async (id: string) => {
    await fetch(`/api/automation/rules/${encodeURIComponent(id)}`, { method: 'DELETE' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#1e2633] bg-[#0b0e14] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#18202c] px-4 py-3">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              System Settings & Integration Links
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenWizard();
              }}
              className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" /> Re-run Setup Wizard
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#232d3d] p-1 text-slate-400 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-[#18202c] bg-[#080b10] px-4 py-2 text-xs">
          {[
            ['show', 'Show Control & PCO'],
            ['broadcast', 'Audio, RF & Broadcast'],
            ['audio', 'Audio Routing & Calibration'],
            ['rooms', 'Rooms & Campuses'],
            ['rules', 'Automation Rules'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key as typeof tab)}
              className={`rounded px-2.5 py-1 font-medium ${
                tab === key
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-400 hover:bg-[#111620] hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-auto p-4">
          {tab === 'show' &&
            INTEGRATION_GUIDES.filter((g) => g.category === 'show').map((guide) => (
              <IntegrationConfigCard
                key={guide.provider}
                guide={guide}
                record={cfgByProvider.get(guide.provider)}
              />
            ))}

          {tab === 'broadcast' &&
            INTEGRATION_GUIDES.filter((g) => g.category !== 'show').map((guide) => (
              <IntegrationConfigCard
                key={guide.provider}
                guide={guide}
                record={cfgByProvider.get(guide.provider)}
              />
            ))}

          {tab === 'audio' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs text-slate-400">
                  Assign Windows ASIO/Dante or WASAPI input channels to internal meters & adjust dB calibration.
                </div>
                <button
                  type="button"
                  onClick={onRefreshAudio}
                  className="rounded border border-[#232d3d] bg-[#111620] px-2.5 py-1 text-xs text-slate-200 hover:bg-[#1a2230]"
                >
                  Rescan Windows Drivers
                </button>
              </div>
              {snapshot.audioRoutes.map((rt) => (
                <div
                  key={rt.id}
                  className="grid grid-cols-1 items-center gap-2 rounded border border-[#18202c] bg-[#080b10] p-2.5 text-xs sm:grid-cols-4"
                >
                  <input
                    type="text"
                    defaultValue={rt.channelLabel}
                    onBlur={(e) => onSaveAudioRoute({ ...rt, channelLabel: e.target.value })}
                    className="rounded border border-[#1e2633] bg-[#0b0e14] px-2 py-1 text-slate-100"
                  />
                  <select
                    value={rt.targetRole}
                    onChange={(e) =>
                      onSaveAudioRoute({
                        ...rt,
                        targetRole: e.target.value as AudioRouteConfig['targetRole'],
                      })
                    }
                    className="rounded border border-[#1e2633] bg-[#0b0e14] px-2 py-1 font-mono text-[11px] text-sky-300"
                  >
                    <option value="spl_rta">SPL + RTA Analyzer</option>
                    <option value="broadcast_meter">Broadcast Meter</option>
                    <option value="comms_stt">Comms Transcription</option>
                    <option value="unassigned">Unassigned</option>
                  </select>
                  <label className="flex items-center gap-1.5 font-mono text-[11px] text-slate-300">
                    Cal Offset:
                    <input
                      type="number"
                      step="0.5"
                      defaultValue={rt.calibrationOffsetDb}
                      onBlur={(e) =>
                        onSaveAudioRoute({
                          ...rt,
                          calibrationOffsetDb: Number(e.target.value) || 0,
                        })
                      }
                      className="w-16 rounded border border-[#1e2633] bg-[#0b0e14] px-1.5 py-1 text-slate-100"
                    />
                  </label>
                  <label className="flex items-center justify-end gap-1.5 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      checked={rt.enabled}
                      onChange={(e) => onSaveAudioRoute({ ...rt, enabled: e.target.checked })}
                      className="accent-sky-400"
                    />
                    Enabled
                  </label>
                </div>
              ))}
            </div>
          )}

          {tab === 'rooms' && (
            <div className="space-y-3">
              {snapshot.rooms.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded border border-[#18202c] bg-[#080b10] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: r.color }} />
                    <span className="font-semibold text-slate-100">{r.name}</span>
                    <span className="text-slate-400">({r.campus})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteRoom(r.id)}
                    className="rounded border border-[#232d3d] p-1 text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <form
                onSubmit={(e) => void addRoom(e)}
                className="flex flex-wrap items-end gap-2 rounded border border-[#18202c] bg-[#080b10] p-3"
              >
                <input
                  type="text"
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  placeholder="New Room Name"
                  className="flex-1 rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-1.5 text-xs text-slate-100"
                />
                <input
                  type="text"
                  value={newRoomCampus}
                  onChange={(e) => setNewRoomCampus(e.target.value)}
                  placeholder="Campus"
                  className="flex-1 rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-1.5 text-xs text-slate-100"
                />
                <input
                  type="color"
                  value={newRoomColor}
                  onChange={(e) => setNewRoomColor(e.target.value)}
                  className="h-8 w-12 rounded border border-[#1e2633] bg-[#0b0e14]"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Room
                </button>
              </form>
            </div>
          )}

          {tab === 'rules' && (
            <div className="space-y-3">
              {snapshot.automationRules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between rounded border border-[#18202c] bg-[#080b10] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-100">{rule.name}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {rule.triggerType} ({rule.triggerMatch}) → {rule.actionType}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteRule(rule.id)}
                    className="rounded border border-[#232d3d] p-1 text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <form
                onSubmit={(e) => void addRule(e)}
                className="flex flex-wrap items-end gap-2 rounded border border-[#18202c] bg-[#080b10] p-3"
              >
                <input
                  type="text"
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="Rule Name (e.g. Message Cue -> Lighting Dim)"
                  className="flex-1 rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-1.5 text-xs text-slate-100"
                />
                <input
                  type="text"
                  value={ruleMatch}
                  onChange={(e) => setRuleMatch(e.target.value)}
                  placeholder="Match (song / message)"
                  className="w-36 rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-1.5 text-xs text-slate-100"
                />
                <input
                  type="text"
                  value={ruleOscAddr}
                  onChange={(e) => setRuleOscAddr(e.target.value)}
                  placeholder="/osc/address"
                  className="w-40 rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200"
                >
                  <Plus className="h-3.5 w-3.5" /> Add OSC Rule
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
