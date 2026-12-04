import { useState } from 'react';
import { Building2, Lock, Pencil, Plus, Settings, Sparkles, Trash2, Users, X } from 'lucide-react';
import type {
  AudioRouteConfig,
  AutomationRule,
  OperatorAccount,
  OperatorRole,
  OrganizationScale,
  SystemSnapshot,
} from '@all-access/protocol';
import { INTEGRATION_GUIDES } from '../data/setupGuides';
import { IntegrationConfigCard } from './IntegrationConfigCard';

interface SettingsModalProps {
  snapshot: SystemSnapshot;
  onSaveAudioRoute: (route: AudioRouteConfig) => void;
  onRefreshAudio: () => void;
  onOpenWizard: () => void;
  onClose: () => void;
}

type SettingsTab = 'org' | 'show' | 'broadcast' | 'audio' | 'rooms' | 'rules';

export function SettingsModal({
  snapshot,
  onSaveAudioRoute,
  onRefreshAudio,
  onOpenWizard,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('org');
  const [orgName, setOrgName] = useState(snapshot.orgSettings.organizationName);
  const [scaleTier, setScaleTier] = useState<OrganizationScale>(snapshot.orgSettings.scaleTier);
  const [requireLanAuth, setRequireLanAuth] = useState(snapshot.orgSettings.requireLanAuth);
  const [orgStatus, setOrgStatus] = useState<string | null>(null);

  const [opEditId, setOpEditId] = useState<string | undefined>(undefined);
  const [opUsername, setOpUsername] = useState('');
  const [opDisplayName, setOpDisplayName] = useState('');
  const [opRole, setOpRole] = useState<OperatorRole>('operator');
  const [opCampusScope, setOpCampusScope] = useState('all');
  const [opPin, setOpPin] = useState('');
  const [opError, setOpError] = useState<string | null>(null);

  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCampus, setNewRoomCampus] = useState('Central Campus');
  const [newRoomColor, setNewRoomColor] = useState('#38bdf8');
  const [ruleName, setRuleName] = useState('');
  const [ruleMatch, setRuleMatch] = useState('song');
  const [ruleOscAddr, setRuleOscAddr] = useState('/lighting/cue/go');

  const cfgByProvider = new Map(snapshot.integrationConfigs.map((c) => [c.provider, c]));

  const saveOrg = async (applyRecommendedPreset: boolean) => {
    setOrgStatus(null);
    const res = await fetch('/api/org', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organizationName: orgName.trim() || 'Production Venue',
        scaleTier,
        requireLanAuth,
        applyRecommendedPreset,
      }),
    });
    if (res.ok) {
      setOrgStatus(
        applyRecommendedPreset
          ? 'Saved organization settings & switched to recommended preset.'
          : 'Saved organization settings.',
      );
    }
  };

  const startEditOperator = (op: OperatorAccount) => {
    setOpEditId(op.id);
    setOpUsername(op.username);
    setOpDisplayName(op.displayName);
    setOpRole(op.role);
    setOpCampusScope(op.campusScope);
    setOpPin('');
    setOpError(null);
  };

  const resetOpForm = () => {
    setOpEditId(undefined);
    setOpUsername('');
    setOpDisplayName('');
    setOpRole('operator');
    setOpCampusScope('all');
    setOpPin('');
    setOpError(null);
  };

  const saveOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpError(null);
    if (!opUsername.trim() || !opDisplayName.trim()) {
      setOpError('Username and display name are required.');
      return;
    }
    if (!opEditId && !opPin.trim()) {
      setOpError('A PIN is required when creating a new operator.');
      return;
    }
    const res = await fetch('/api/operators', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: opEditId,
        username: opUsername.trim(),
        displayName: opDisplayName.trim(),
        role: opRole,
        campusScope: opCampusScope.trim() || '*',
        pin: opPin.trim() || undefined,
      }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setOpError(data.error ?? 'Failed to save operator');
      return;
    }
    resetOpForm();
  };

  const deleteOperator = async (id: string) => {
    setOpError(null);
    const res = await fetch(`/api/operators/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setOpError(data.error ?? 'Failed to delete operator');
    }
  };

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
            ['org', 'Venue, Scale & Operators'],
            ['show', 'Show Control & PCO'],
            ['broadcast', 'Audio, RF & Broadcast'],
            ['audio', 'Audio Routing & Calibration'],
            ['rooms', 'Rooms & Campuses'],
            ['rules', 'Automation Rules'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key as SettingsTab)}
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
          {tab === 'org' && (
            <div className="space-y-4">
              {/* Organization & Scale Tier */}
              <div className="space-y-3 rounded-lg border border-[#18202c] bg-[#080b10] p-3.5 text-xs">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-sky-400" />
                  <h3 className="font-bold uppercase tracking-wider text-slate-100">
                    Organization & Scale Profile
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400">Venue / Church Name</span>
                    <input
                      type="text"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      className="w-full rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-1.5 text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400">Production Scale Tier</span>
                    <select
                      value={scaleTier}
                      onChange={(e) => setScaleTier(e.target.value as OrganizationScale)}
                      className="w-full rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-1.5 text-slate-100"
                    >
                      <option value="small">Small / Portable (50–300)</option>
                      <option value="medium">Sanctuary & FOH Team (300–2,500)</option>
                      <option value="mega">Multi-Campus Broadcast (2,500–50,000+)</option>
                    </select>
                  </label>
                </div>

                <label className="flex cursor-pointer items-center gap-2 rounded border border-[#1a2230] bg-[#0b0e14] px-3 py-2">
                  <input
                    type="checkbox"
                    checked={requireLanAuth}
                    onChange={(e) => setRequireLanAuth(e.target.checked)}
                    className="h-3.5 w-3.5 accent-sky-500"
                  />
                  <Lock className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-slate-200">
                    Require Operator PIN sign-in to unlock dashboard & LAN stations
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {orgStatus ? (
                    <span className="text-[11px] text-emerald-300">{orgStatus}</span>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      Changes broadcast immediately to all connected consoles.
                    </span>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void saveOrg(false)}
                      className="rounded border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      Save Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => void saveOrg(true)}
                      className="rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      Save & Apply Tier Preset
                    </button>
                  </div>
                </div>
              </div>

              {/* Operators & Station PINs */}
              <div className="space-y-3 rounded-lg border border-[#18202c] bg-[#080b10] p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-sky-400" />
                    <h3 className="font-bold uppercase tracking-wider text-slate-100">
                      Operator Accounts & Station PINs
                    </h3>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">
                    Default PINs: admin 1234 · foh 2222 · td 3333 · stage 0000
                  </span>
                </div>

                {opError && (
                  <div className="rounded border border-red-500/40 bg-red-950/40 px-3 py-1.5 text-red-200">
                    {opError}
                  </div>
                )}

                <div className="space-y-1.5">
                  {snapshot.operators.map((op) => (
                    <div
                      key={op.id}
                      className="flex items-center justify-between rounded border border-[#1a2230] bg-[#0b0e14] px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-100">{op.displayName}</span>
                        <span className="font-mono text-[10px] text-slate-400">@{op.username}</span>
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-sky-300">
                          {op.role}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          Scope: {op.campusScope}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditOperator(op)}
                          className="rounded border border-[#232d3d] p-1 text-slate-400 hover:border-sky-500/40 hover:text-sky-200"
                          title="Edit operator / reset PIN"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteOperator(op.id)}
                          className="rounded border border-[#232d3d] p-1 text-slate-400 hover:border-red-500/40 hover:text-red-300"
                          title="Delete operator"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => void saveOperator(e)}
                  className="grid grid-cols-1 gap-2 rounded border border-[#1a2230] bg-[#0b0e14] p-2.5 sm:grid-cols-6"
                >
                  <input
                    type="text"
                    placeholder="username"
                    value={opUsername}
                    onChange={(e) => setOpUsername(e.target.value)}
                    disabled={Boolean(opEditId)}
                    className="rounded border border-[#1e2633] bg-[#080b10] px-2 py-1 text-slate-100 disabled:opacity-60"
                  />
                  <input
                    type="text"
                    placeholder="Display Name"
                    value={opDisplayName}
                    onChange={(e) => setOpDisplayName(e.target.value)}
                    className="rounded border border-[#1e2633] bg-[#080b10] px-2 py-1 text-slate-100"
                  />
                  <select
                    value={opRole}
                    onChange={(e) => setOpRole(e.target.value as OperatorRole)}
                    className="rounded border border-[#1e2633] bg-[#080b10] px-2 py-1 text-slate-200"
                  >
                    <option value="admin">Admin</option>
                    <option value="operator">Operator (FOH/TD)</option>
                    <option value="audio">Audio Engineer</option>
                    <option value="display">Stage Display</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Campus (all)"
                    value={opCampusScope}
                    onChange={(e) => setOpCampusScope(e.target.value)}
                    className="rounded border border-[#1e2633] bg-[#080b10] px-2 py-1 text-slate-100"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    placeholder={opEditId ? 'New PIN (optional)' : 'PIN (e.g. 4321)'}
                    value={opPin}
                    onChange={(e) => setOpPin(e.target.value)}
                    className="rounded border border-[#1e2633] bg-[#080b10] px-2 py-1 font-mono text-slate-100"
                  />
                  <div className="flex gap-1">
                    <button
                      type="submit"
                      className="flex-1 rounded bg-emerald-500/20 px-2 py-1 font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
                    >
                      {opEditId ? 'Update' : 'Add'}
                    </button>
                    {opEditId && (
                      <button
                        type="button"
                        onClick={resetOpForm}
                        className="rounded border border-[#232d3d] px-2 py-1 text-slate-400 hover:text-slate-200"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              </div>
            </div>
          )}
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
