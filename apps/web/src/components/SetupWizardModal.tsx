import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Crown,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AudioRouteConfig, OrganizationScale, SystemSnapshot } from '@all-access/protocol';
import { INTEGRATION_GUIDES } from '../data/setupGuides';
import { apiFetch } from '../lib/api';
import { IntegrationConfigCard } from './IntegrationConfigCard';

interface SetupWizardModalProps {
  snapshot: SystemSnapshot;
  isAdmin: boolean;
  onOpenAuth: () => void;
  onActivatePreset: (presetId: string) => void;
  onSaveAudioRoute: (route: AudioRouteConfig) => void;
  onClose: () => void;
}

const STEPS = [
  '1. Venue & Displays',
  '2. Rooms & Campuses',
  '3. Audio & SPL',
  '4. Show Control',
  '5. Audio, RF & Stream',
];

const SCALE_TIERS: Array<{
  tier: OrganizationScale;
  title: string;
  range: string;
  desc: string;
}> = [
  {
    tier: 'small',
    title: 'Portable / Small Booth',
    range: '50 – 300 attendees',
    desc: 'Single booth laptop: countdown, manual cues, checklist, handover notes & audio meter.',
  },
  {
    tier: 'medium',
    title: 'Sanctuary & FOH Team',
    range: '300 – 2,500 attendees',
    desc: 'Separate FOH Audio, Lighting/Video & PCO/ProPresenter station presets.',
  },
  {
    tier: 'mega',
    title: 'Multi-Campus Broadcast',
    range: '2,500 – 50,000+ attendees',
    desc: 'Master TD view, multi-room drift matrix, RF telemetry, NDI/Resi & Broadcast metrics.',
  },
];

export function SetupWizardModal({
  snapshot,
  isAdmin,
  onOpenAuth,
  onActivatePreset,
  onSaveAudioRoute,
  onClose,
}: SetupWizardModalProps) {
  const [step, setStep] = useState(0);
  const [orgName, setOrgName] = useState(snapshot.orgSettings.organizationName);
  const [scaleTier, setScaleTier] = useState<OrganizationScale>(snapshot.orgSettings.scaleTier);
  const [savingOrg, setSavingOrg] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCampus, setNewRoomCampus] = useState('Main Campus');
  const [newRoomColor, setNewRoomColor] = useState('#38bdf8');
  const [finishing, setFinishing] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const cfgByProvider = new Map(snapshot.integrationConfigs.map((c) => [c.provider, c]));

  const saveOrgProfile = async (nextScale: OrganizationScale, applyRecommendedPreset: boolean) => {
    if (!isAdmin) return;
    setScaleTier(nextScale);
    setSavingOrg(true);
    setErrMsg(null);
    try {
      const res = await apiFetch('/api/org', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName: orgName.trim() || 'Production Venue',
          scaleTier: nextScale,
          applyRecommendedPreset,
        }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setErrMsg(d.error || 'Admin authentication required');
      }
    } finally {
      setSavingOrg(false);
    }
  };

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newRoomName.trim()) return;
    await apiFetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newRoomName.trim(),
        campus: newRoomCampus.trim() || 'Main Campus',
        color: newRoomColor,
      }),
    });
    setNewRoomName('');
  };

  const handleDeleteRoom = async (roomId: string) => {
    if (!isAdmin) return;
    await apiFetch(`/api/rooms/${encodeURIComponent(roomId)}`, { method: 'DELETE' });
  };

  const completeSetup = async () => {
    if (!isAdmin) {
      onClose();
      return;
    }
    setFinishing(true);
    try {
      await apiFetch('/api/setup/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: true }),
      });
      onClose();
    } finally {
      setFinishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="studio-card glass-modal-enter flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[28px]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/35 bg-sky-500/15 text-sky-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                Production Setup Wizard
              </h2>
              <p className="text-xs text-slate-400">
                Configure organization scale, rooms, Windows audio calibration & live integrations.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void completeSetup()}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-400 hover:text-white"
          >
            <X className="h-3.5 w-3.5" /> {isAdmin ? 'Skip for now' : 'Close'}
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-5 gap-1.5 border-b border-white/[0.07] bg-black/25 px-5 py-2.5">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`rounded-lg px-2 py-1.5 text-left font-mono text-[10px] font-semibold transition-colors ${
                step === idx
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                  : idx < step
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-auto p-5">
          {!isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/30 px-4 py-3 text-xs text-amber-100">
              <span className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                Sign in with your <strong className="mx-1">Admin</strong> account (default PIN: 1234)
                to save backend setup changes.
              </span>
              <button
                type="button"
                onClick={onOpenAuth}
                className="flex items-center gap-1.5 rounded-lg bg-amber-500/25 px-3 py-1.5 font-semibold text-amber-100 ring-1 ring-amber-400/50 hover:bg-amber-500/35"
              >
                <Crown className="h-3.5 w-3.5" /> Unlock Admin
              </button>
            </div>
          )}

          {errMsg && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {errMsg}
            </div>
          )}

          {step === 0 && (
            <div className="space-y-4">
              <div className="studio-inset space-y-2.5 rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-sky-400" />
                    <h3 className="text-sm font-semibold text-slate-100">
                      Organization Name & Production Scale
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={!isAdmin || savingOrg}
                    onClick={() => void saveOrgProfile(scaleTier, false)}
                    className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                  >
                    {savingOrg ? 'Saving...' : 'Save Name'}
                  </button>
                </div>

                <input
                  type="text"
                  disabled={!isAdmin}
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  onBlur={() => void saveOrgProfile(scaleTier, false)}
                  placeholder="Church / Venue Name (e.g. Grace Fellowship Main)"
                  className="studio-input w-full px-3 py-2 text-xs disabled:opacity-50"
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {SCALE_TIERS.map((item) => {
                    const selected = scaleTier === item.tier;
                    return (
                      <button
                        key={item.tier}
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => void saveOrgProfile(item.tier, true)}
                        className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors disabled:opacity-60 ${
                          selected
                            ? 'border-emerald-500/60 bg-emerald-500/15'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-100">{item.title}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-bold ${
                              selected
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-white/[0.06] text-slate-400'
                            }`}
                          >
                            {item.range}
                          </span>
                        </div>
                        <span className="mt-1 text-[11px] text-slate-400">{item.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Primary Station Layout Preset
                </h3>
                <p className="text-xs text-slate-400">
                  Selecting a scale auto-picks a starter layout, or choose any console role below.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {snapshot.presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onActivatePreset(p.id)}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                      snapshot.activePresetId === p.id
                        ? 'border-sky-500/60 bg-sky-500/15'
                        : 'border-white/[0.07] bg-white/[0.02] hover:border-white/20'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-xs font-bold text-slate-100">{p.name}</span>
                      {snapshot.activePresetId === p.id && (
                        <span className="rounded-full bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] text-sky-300">
                          SELECTED
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 text-[11px] text-sky-400">{p.role}</span>
                    <span className="mt-1 text-[11px] text-slate-400">{p.description}</span>
                  </button>
                ))}
              </div>

              <div className="studio-inset rounded-xl p-3.5">
                <div className="font-mono text-[10px] uppercase text-slate-400">
                  Multi-Display LAN URLs (open on iPads, Stage TVs, or Broadcast PCs)
                </div>
                <div className="mt-2 flex flex-wrap gap-2 font-mono text-xs text-sky-300">
                  {snapshot.health.lanUrls.map((u) => (
                    <span
                      key={u}
                      className="rounded-lg border border-white/[0.08] bg-black/40 px-2.5 py-1"
                    >
                      {u}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">Customize Rooms & Campuses</h3>
                <p className="text-xs text-slate-400">
                  Every room gets an independent Show Timer, Over/Under Drift tracker, Readiness Checklist, and Run of Show.
                </p>
              </div>
              <div className="space-y-2">
                {snapshot.rooms.map((r) => (
                  <div
                    key={r.id}
                    className="studio-inset flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: r.color }} />
                      <div>
                        <div className="font-semibold text-slate-100">{r.name}</div>
                        <div className="text-[11px] text-slate-400">{r.campus}</div>
                      </div>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteRoom(r.id)}
                        className="rounded-lg border border-white/10 p-1 text-slate-400 hover:border-red-500/40 hover:text-red-400"
                        title="Delete room"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {isAdmin && (
                <form
                  onSubmit={(e) => void handleAddRoom(e)}
                  className="studio-inset flex flex-wrap items-end gap-2 rounded-xl p-3.5"
                >
                  <label className="flex flex-1 flex-col gap-1 text-[10px] text-slate-400">
                    ROOM NAME
                    <input
                      type="text"
                      value={newRoomName}
                      onChange={(e) => setNewRoomName(e.target.value)}
                      placeholder="e.g. Kids Auditorium"
                      className="studio-input px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  <label className="flex flex-1 flex-col gap-1 text-[10px] text-slate-400">
                    CAMPUS
                    <input
                      type="text"
                      value={newRoomCampus}
                      onChange={(e) => setNewRoomCampus(e.target.value)}
                      placeholder="Central Campus"
                      className="studio-input px-2.5 py-1.5 text-xs"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-slate-400">
                    COLOR
                    <input
                      type="color"
                      value={newRoomColor}
                      onChange={(e) => setNewRoomColor(e.target.value)}
                      className="h-8 w-12 rounded border border-white/15 bg-black"
                    />
                  </label>
                  <button
                    type="submit"
                    className="flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Room
                  </button>
                </form>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Windows Audio Drivers (ASIO / Dante & WASAPI) & SPL Calibration
                </h3>
                <ol className="studio-inset mt-2 list-decimal space-y-1 rounded-xl py-2.5 pl-7 pr-3 text-[11px] text-slate-300">
                  <li>
                    Install <strong>Dante Virtual Soundcard</strong> (ASIO mode) or your USB console driver on this Windows PC.
                  </li>
                  <li>
                    Play a 94 dB SPL 1 kHz calibrator tone and adjust the <strong>Cal Offset (dB)</strong> below.
                  </li>
                </ol>
              </div>
              <div className="space-y-2">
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
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              {INTEGRATION_GUIDES.filter((g) => g.category === 'show').map((guide) => (
                <IntegrationConfigCard
                  key={guide.provider}
                  guide={guide}
                  record={cfgByProvider.get(guide.provider)}
                  defaultOpenGuide
                  readOnly={!isAdmin}
                />
              ))}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              {INTEGRATION_GUIDES.filter((g) => g.category !== 'show').map((guide) => (
                <IntegrationConfigCard
                  key={guide.provider}
                  guide={guide}
                  record={cfgByProvider.get(guide.provider)}
                  readOnly={!isAdmin}
                />
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.08] disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/20 px-4 py-1.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30"
            >
              Next Step <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={finishing}
              onClick={() => void completeSetup()}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/20 px-4 py-1.5 text-xs font-semibold text-emerald-100 hover:bg-emerald-500/30"
            >
              <Check className="h-3.5 w-3.5" />
              {finishing ? 'Launching...' : isAdmin ? 'Finish & Launch Dashboard' : 'Close'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
