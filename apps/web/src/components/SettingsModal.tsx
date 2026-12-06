import { useState } from 'react';
import {
  Building2,
  Crown,
  Lock,
  Pencil,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AudioRouteConfig,
  AutomationRule,
  OperatorAccount,
  OperatorRole,
  OrganizationScale,
  SystemSnapshot,
} from '@all-access/protocol';
import { INTEGRATION_GUIDES } from '../data/setupGuides';
import { apiFetch, apiJson } from '../lib/api';
import { IntegrationConfigCard } from './IntegrationConfigCard';

interface SettingsModalProps {
  snapshot: SystemSnapshot;
  isAdmin: boolean;
  currentOperator: OperatorAccount | null;
  onSaveAudioRoute: (route: AudioRouteConfig) => void;
  onRefreshAudio: () => void;
  onOpenWizard: () => void;
  onOpenAuth: () => void;
  onClose: () => void;
}

type SettingsTab = 'org' | 'show' | 'broadcast' | 'audio' | 'rooms' | 'rules';

export function SettingsModal({
  snapshot,
  isAdmin,
  currentOperator,
  onSaveAudioRoute,
  onRefreshAudio,
  onOpenWizard,
  onOpenAuth,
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
  const [roomOrRuleErr, setRoomOrRuleErr] = useState<string | null>(null);

  const cfgByProvider = new Map(snapshot.integrationConfigs.map((c) => [c.provider, c]));

  const saveOrg = async (applyRecommendedPreset: boolean) => {
    if (!isAdmin) return;
    setOrgStatus(null);
    try {
      await apiJson('/api/org', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName: orgName.trim() || 'Production Venue',
          scaleTier,
          requireLanAuth,
          applyRecommendedPreset,
        }),
      });
      setOrgStatus(
        applyRecommendedPreset
          ? 'Saved organization settings & switched to recommended preset.'
          : 'Saved organization settings.',
      );
    } catch (err) {
      setOrgStatus(err instanceof Error ? err.message : 'Failed to update settings');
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
    if (!isAdmin) return;
    setOpError(null);
    if (!opUsername.trim() || !opDisplayName.trim()) {
      setOpError('Username and display name are required.');
      return;
    }
    if (!opEditId && !opPin.trim()) {
      setOpError('A PIN is required when creating a new operator.');
      return;
    }
    try {
      await apiJson('/api/operators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: opEditId,
          username: opUsername.trim(),
          displayName: opDisplayName.trim(),
          role: opRole,
          campusScope: opCampusScope.trim() || 'all',
          pin: opPin.trim() || undefined,
        }),
      });
      resetOpForm();
    } catch (err) {
      setOpError(err instanceof Error ? err.message : 'Failed to save operator');
    }
  };

  const deleteOperator = async (id: string) => {
    if (!isAdmin) return;
    setOpError(null);
    try {
      await apiJson(`/api/operators/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      setOpError(err instanceof Error ? err.message : 'Failed to delete operator');
    }
  };

  const addRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newRoomName.trim()) return;
    setRoomOrRuleErr(null);
    try {
      await apiJson('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newRoomName.trim(),
          campus: newRoomCampus.trim() || 'Main',
          color: newRoomColor,
        }),
      });
      setNewRoomName('');
    } catch (err) {
      setRoomOrRuleErr(err instanceof Error ? err.message : 'Failed to add room');
    }
  };

  const deleteRoom = async (id: string) => {
    if (!isAdmin) return;
    setRoomOrRuleErr(null);
    try {
      await apiJson(`/api/rooms/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch (err) {
      setRoomOrRuleErr(err instanceof Error ? err.message : 'Failed to delete room');
    }
  };

  const addRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !ruleName.trim()) return;
    setRoomOrRuleErr(null);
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
    const res = await apiFetch('/api/automation/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rule),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setRoomOrRuleErr(err.error || 'Admin access required');
      return;
    }
    setRuleName('');
  };

  const deleteRule = async (id: string) => {
    if (!isAdmin) return;
    await apiFetch(`/api/automation/rules/${encodeURIComponent(id)}`, { method: 'DELETE' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="studio-card glass-modal-enter flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[28px]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/35 bg-sky-500/15 text-sky-300">
              <Settings className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                System Settings & Backend Configuration
              </h2>
              <p className="text-[11px] text-slate-400">
                Organization profile, operator accounts, hardware links & automation engine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenWizard();
                }}
                className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
              >
                <Sparkles className="h-3.5 w-3.5" /> Setup Wizard
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1 border-b border-white/[0.07] bg-black/25 px-5 py-2 text-xs">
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
              className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                tab === key
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                  : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-3 overflow-auto p-5">
          {!isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-100">
              <div className="flex items-center gap-2.5">
                <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                <div>
                  <div className="font-bold">Admin Account Required for Backend Changes</div>
                  <div className="text-[11px] text-amber-200/80">
                    Signed in as:{' '}
                    <span className="font-mono font-semibold">
                      {currentOperator
                        ? `${currentOperator.displayName} (${currentOperator.role.toUpperCase()})`
                        : 'Guest (Read-Only Backend)'}
                    </span>
                    . Only <span className="font-semibold">Admin</span> accounts can modify integrations,
                    accounts, rooms, audio calibration, or rules.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 rounded-lg bg-amber-500/25 px-3 py-1.5 font-semibold text-amber-100 ring-1 ring-amber-400/50 hover:bg-amber-500/35"
              >
                <Crown className="h-3.5 w-3.5" /> Sign In as Admin
              </button>
            </div>
          )}

          {roomOrRuleErr && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {roomOrRuleErr}
            </div>
          )}

          {tab === 'org' && (
            <div className="space-y-4">
              {/* Organization & Scale Tier */}
              <div className="studio-inset space-y-3 rounded-xl p-4 text-xs">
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
                      disabled={!isAdmin}
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      className="studio-input w-full px-3 py-1.5 disabled:opacity-50"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400">Production Scale Tier</span>
                    <select
                      disabled={!isAdmin}
                      value={scaleTier}
                      onChange={(e) => setScaleTier(e.target.value as OrganizationScale)}
                      className="studio-input w-full px-3 py-1.5 disabled:opacity-50"
                    >
                      <option value="small">Small / Portable (50–300)</option>
                      <option value="medium">Sanctuary & FOH Team (300–2,500)</option>
                      <option value="mega">Multi-Campus Broadcast (2,500–50,000+)</option>
                    </select>
                  </label>
                </div>

                <label
                  className={`flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 ${
                    isAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!isAdmin}
                    checked={requireLanAuth}
                    onChange={(e) => setRequireLanAuth(e.target.checked)}
                    className="h-3.5 w-3.5 accent-sky-500"
                  />
                  <Lock className="h-3.5 w-3.5 text-amber-400" />
                  <span className="text-slate-200">
                    Require Operator PIN sign-in for ALL live controls across LAN & stations
                  </span>
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {orgStatus ? (
                    <span className="text-[11px] text-emerald-300">{orgStatus}</span>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      Backend changes always require an authenticated Admin session.
                    </span>
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => void saveOrg(false)}
                      className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                    >
                      Save Settings
                    </button>
                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => void saveOrg(true)}
                      className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
                    >
                      Save & Apply Tier Preset
                    </button>
                  </div>
                </div>
              </div>

              {/* Operators & Station PINs */}
              <div className="studio-inset space-y-3 rounded-xl p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-sky-400" />
                    <h3 className="font-bold uppercase tracking-wider text-slate-100">
                      Operator Accounts & Role Permissions
                    </h3>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">
                    Only ADMIN edits backend, layouts, integrations & rooms
                  </span>
                </div>

                {opError && (
                  <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-1.5 text-red-200">
                    {opError}
                  </div>
                )}

                <div className="space-y-1.5">
                  {snapshot.operators.map((op) => (
                    <div
                      key={op.id}
                      className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-100">{op.displayName}</span>
                        <span className="font-mono text-[10px] text-slate-400">@{op.username}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            op.role === 'admin'
                              ? 'bg-amber-500/20 text-amber-300'
                              : op.role === 'operator'
                                ? 'bg-sky-500/15 text-sky-300'
                                : op.role === 'audio'
                                  ? 'bg-purple-500/15 text-purple-300'
                                  : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {op.role}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          Scope: {op.campusScope}
                        </span>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditOperator(op)}
                            className="rounded-lg border border-white/10 p-1 text-slate-400 hover:border-sky-500/40 hover:text-sky-200"
                            title="Edit operator / reset PIN"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteOperator(op.id)}
                            className="rounded-lg border border-white/10 p-1 text-slate-400 hover:border-red-500/40 hover:text-red-300"
                            title="Delete operator"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {isAdmin && (
                  <form
                    onSubmit={(e) => void saveOperator(e)}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-white/[0.06] bg-black/30 p-3 sm:grid-cols-6"
                  >
                    <input
                      type="text"
                      placeholder="username"
                      value={opUsername}
                      onChange={(e) => setOpUsername(e.target.value)}
                      disabled={Boolean(opEditId)}
                      className="studio-input px-2.5 py-1.5 disabled:opacity-60"
                    />
                    <input
                      type="text"
                      placeholder="Display Name"
                      value={opDisplayName}
                      onChange={(e) => setOpDisplayName(e.target.value)}
                      className="studio-input px-2.5 py-1.5"
                    />
                    <select
                      value={opRole}
                      onChange={(e) => setOpRole(e.target.value as OperatorRole)}
                      className="studio-input px-2.5 py-1.5"
                    >
                      <option value="admin">Admin (Full Backend)</option>
                      <option value="operator">Operator (FOH/TD)</option>
                      <option value="audio">Audio Engineer</option>
                      <option value="display">Stage Display (Read-Only)</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Campus (all)"
                      value={opCampusScope}
                      onChange={(e) => setOpCampusScope(e.target.value)}
                      className="studio-input px-2.5 py-1.5"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      placeholder={opEditId ? 'New PIN (optional)' : 'PIN (e.g. 4321)'}
                      value={opPin}
                      onChange={(e) => setOpPin(e.target.value)}
                      className="studio-input px-2.5 py-1.5 font-mono"
                    />
                    <div className="flex gap-1">
                      <button
                        type="submit"
                        className="flex-1 rounded-lg bg-emerald-500/20 px-2 py-1.5 font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30"
                      >
                        {opEditId ? 'Update' : 'Add'}
                      </button>
                      {opEditId && (
                        <button
                          type="button"
                          onClick={resetOpForm}
                          className="rounded-lg border border-white/10 px-2 py-1.5 text-slate-400 hover:text-white"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}

          {tab === 'show' &&
            INTEGRATION_GUIDES.filter((g) => g.category === 'show').map((guide) => (
              <IntegrationConfigCard
                key={guide.provider}
                guide={guide}
                record={cfgByProvider.get(guide.provider)}
                readOnly={!isAdmin}
              />
            ))}

          {tab === 'broadcast' &&
            INTEGRATION_GUIDES.filter((g) => g.category !== 'show').map((guide) => (
              <IntegrationConfigCard
                key={guide.provider}
                guide={guide}
                record={cfgByProvider.get(guide.provider)}
                readOnly={!isAdmin}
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
                  className="rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.08]"
                >
                  Rescan Windows Drivers
                </button>
              </div>
              {snapshot.audioRoutes.map((rt) => (
                <div
                  key={rt.id}
                  className="studio-inset grid grid-cols-1 items-center gap-2 rounded-xl p-3 text-xs sm:grid-cols-4"
                >
                  <input
                    type="text"
                    disabled={!isAdmin}
                    defaultValue={rt.channelLabel}
                    onBlur={(e) => onSaveAudioRoute({ ...rt, channelLabel: e.target.value })}
                    className="studio-input px-2.5 py-1 disabled:opacity-50"
                  />
                  <select
                    disabled={!isAdmin}
                    value={rt.targetRole}
                    onChange={(e) =>
                      onSaveAudioRoute({
                        ...rt,
                        targetRole: e.target.value as AudioRouteConfig['targetRole'],
                      })
                    }
                    className="studio-input px-2.5 py-1 font-mono text-[11px] text-sky-300 disabled:opacity-50"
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
                      disabled={!isAdmin}
                      defaultValue={rt.calibrationOffsetDb}
                      onBlur={(e) =>
                        onSaveAudioRoute({
                          ...rt,
                          calibrationOffsetDb: Number(e.target.value) || 0,
                        })
                      }
                      className="studio-input w-16 px-2 py-1 disabled:opacity-50"
                    />
                  </label>
                  <label className="flex items-center justify-end gap-1.5 text-[11px] text-slate-300">
                    <input
                      type="checkbox"
                      disabled={!isAdmin}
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
                  className="studio-inset flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: r.color }} />
                    <span className="font-semibold text-slate-100">{r.name}</span>
                    <span className="text-slate-400">({r.campus})</span>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void deleteRoom(r.id)}
                      className="rounded-lg border border-white/10 p-1 text-slate-400 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {isAdmin && (
                <form
                  onSubmit={(e) => void addRoom(e)}
                  className="studio-inset flex flex-wrap items-end gap-2 rounded-xl p-3"
                >
                  <input
                    type="text"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="New Room Name"
                    className="studio-input flex-1 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={newRoomCampus}
                    onChange={(e) => setNewRoomCampus(e.target.value)}
                    placeholder="Campus"
                    className="studio-input flex-1 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="color"
                    value={newRoomColor}
                    onChange={(e) => setNewRoomColor(e.target.value)}
                    className="h-8 w-12 rounded border border-white/15 bg-black"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Room
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === 'rules' && (
            <div className="space-y-3">
              {snapshot.automationRules.map((rule) => (
                <div
                  key={rule.id}
                  className="studio-inset flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-100">{rule.name}</div>
                    <div className="font-mono text-[10px] text-slate-400">
                      {rule.triggerType} ({rule.triggerMatch}) → {rule.actionType}
                    </div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void deleteRule(rule.id)}
                      className="rounded-lg border border-white/10 p-1 text-slate-400 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {isAdmin && (
                <form
                  onSubmit={(e) => void addRule(e)}
                  className="studio-inset flex flex-wrap items-end gap-2 rounded-xl p-3"
                >
                  <input
                    type="text"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="Rule Name (e.g. Message Cue -> Lighting Dim)"
                    className="studio-input flex-1 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={ruleMatch}
                    onChange={(e) => setRuleMatch(e.target.value)}
                    placeholder="Match (song / message)"
                    className="studio-input w-36 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={ruleOscAddr}
                    onChange={(e) => setRuleOscAddr(e.target.value)}
                    placeholder="/osc/address"
                    className="studio-input w-40 px-2.5 py-1.5 font-mono text-xs"
                  />
                  <button
                    type="submit"
                    className="flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add OSC Rule
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
