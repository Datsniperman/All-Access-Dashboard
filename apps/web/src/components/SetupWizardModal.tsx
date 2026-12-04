import { useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Check, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type { AudioRouteConfig, OrganizationScale, SystemSnapshot } from '@all-access/protocol';
import { INTEGRATION_GUIDES } from '../data/setupGuides';
import { IntegrationConfigCard } from './IntegrationConfigCard';

interface SetupWizardModalProps {
  snapshot: SystemSnapshot;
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
    desc: 'Single booth laptop: giant countdown, manual cues, audio meter & OBS/stage alert.',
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

  const cfgByProvider = new Map(snapshot.integrationConfigs.map((c) => [c.provider, c]));

  const saveOrgProfile = async (nextScale: OrganizationScale, applyRecommendedPreset: boolean) => {
    setScaleTier(nextScale);
    setSavingOrg(true);
    try {
      await fetch('/api/org', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationName: orgName.trim() || 'Production Venue',
          scaleTier: nextScale,
          applyRecommendedPreset,
        }),
      });
    } finally {
      setSavingOrg(false);
    }
  };

  const handleAddRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    await fetch('/api/rooms', {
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
    await fetch(`/api/rooms/${encodeURIComponent(roomId)}`, { method: 'DELETE' });
  };

  const completeSetup = async () => {
    setFinishing(true);
    try {
      await fetch('/api/setup/complete', {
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#1e2633] bg-[#0b0e14] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#18202c] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                First-Time Production Setup Wizard
              </h2>
              <p className="text-xs text-slate-400">
                Configure rooms, Windows audio/Dante calibration, and link your show integrations. You can change any of these later in Settings.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void completeSetup()}
            className="flex items-center gap-1 rounded border border-[#232d3d] px-2.5 py-1 text-xs text-slate-400 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" /> Skip for now
          </button>
        </div>

        {/* Stepper Bar */}
        <div className="grid grid-cols-5 gap-1 border-b border-[#18202c] bg-[#080b10] px-5 py-2">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`rounded px-2 py-1.5 text-left font-mono text-[10px] font-semibold transition-colors ${
                step === idx
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                  : idx < step
                    ? 'bg-emerald-500/10 text-emerald-300'
                    : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-auto p-5">
          {step === 0 && (
            <div className="space-y-4">
              {/* Organization & Scale Selector */}
              <div className="space-y-2.5 rounded-lg border border-[#18202c] bg-[#080b10] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-sky-400" />
                    <h3 className="text-sm font-semibold text-slate-100">
                      Organization Name & Production Scale
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={savingOrg}
                    onClick={() => void saveOrgProfile(scaleTier, false)}
                    className="rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                  >
                    {savingOrg ? 'Saving...' : 'Save Name'}
                  </button>
                </div>

                <input
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  onBlur={() => void saveOrgProfile(scaleTier, false)}
                  placeholder="Church / Venue Name (e.g. Grace Fellowship Main)"
                  className="w-full rounded border border-[#232d3d] bg-[#0b0e14] px-3 py-1.5 text-xs text-slate-100"
                />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {SCALE_TIERS.map((item) => {
                    const selected = scaleTier === item.tier;
                    return (
                      <button
                        key={item.tier}
                        type="button"
                        onClick={() => void saveOrgProfile(item.tier, true)}
                        className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors ${
                          selected
                            ? 'border-emerald-500/60 bg-emerald-500/10'
                            : 'border-[#1e2633] bg-[#0b0e14] hover:border-slate-600'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-100">{item.title}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                              selected
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-slate-800 text-slate-400'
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
                  Choose Your Primary Station Preset
                </h3>
                <p className="text-xs text-slate-400">
                  Selecting a scale above auto-picks a starter preset, or customize any role below. Secondary LAN monitors can pick their own preset independently.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {snapshot.presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onActivatePreset(p.id)}
                    className={`flex flex-col items-start rounded-lg border p-3 text-left transition-colors ${
                      snapshot.activePresetId === p.id
                        ? 'border-sky-500/60 bg-sky-500/10'
                        : 'border-[#1e2633] bg-[#080b10] hover:border-slate-600'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-xs font-bold text-slate-100">{p.name}</span>
                      {snapshot.activePresetId === p.id && (
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                          SELECTED
                        </span>
                      )}
                    </div>
                    <span className="mt-0.5 text-[11px] text-sky-400">{p.role}</span>
                    <span className="mt-1 text-[11px] text-slate-400">{p.description}</span>
                  </button>
                ))}
              </div>

              <div className="rounded-lg border border-[#18202c] bg-[#080b10] p-3">
                <div className="font-mono text-[10px] uppercase text-slate-400">
                  Multi-Display LAN URLs (open on iPads, Stage TVs, or Broadcast PCs)
                </div>
                <div className="mt-1.5 flex flex-wrap gap-2 font-mono text-xs text-sky-300">
                  {snapshot.health.lanUrls.map((u) => (
                    <span key={u} className="rounded border border-[#1e2633] bg-[#0b0e14] px-2 py-1">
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
                <h3 className="text-sm font-semibold text-slate-100">
                  Customize Rooms & Campuses
                </h3>
                <p className="text-xs text-slate-400">
                  Every room gets an independent Show Timer, Over/Under Drift tracker, Run of Show, and Analytics log.
                </p>
              </div>

              <div className="space-y-2">
                {snapshot.rooms.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded border border-[#18202c] bg-[#080b10] px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: r.color }} />
                      <div>
                        <div className="font-semibold text-slate-100">{r.name}</div>
                        <div className="text-[11px] text-slate-400">{r.campus}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteRoom(r.id)}
                      className="rounded border border-[#232d3d] p-1 text-slate-400 hover:border-red-500/40 hover:text-red-400"
                      title="Delete room"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => void handleAddRoom(e)}
                className="flex flex-wrap items-end gap-2 rounded border border-[#18202c] bg-[#080b10] p-3"
              >
                <label className="flex flex-1 flex-col gap-1 text-[10px] text-slate-400">
                  ROOM NAME
                  <input
                    type="text"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="e.g. Kids Auditorium"
                    className="rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </label>
                <label className="flex flex-1 flex-col gap-1 text-[10px] text-slate-400">
                  CAMPUS
                  <input
                    type="text"
                    value={newRoomCampus}
                    onChange={(e) => setNewRoomCampus(e.target.value)}
                    placeholder="Central Campus"
                    className="rounded border border-[#1e2633] bg-[#0b0e14] px-2.5 py-1.5 text-xs text-slate-100"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[10px] text-slate-400">
                  COLOR
                  <input
                    type="color"
                    value={newRoomColor}
                    onChange={(e) => setNewRoomColor(e.target.value)}
                    className="h-8 w-12 rounded border border-[#1e2633] bg-[#0b0e14]"
                  />
                </label>
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Room
                </button>
              </form>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Windows Audio Drivers (ASIO / Dante & WASAPI) & SPL Calibration
                </h3>
                <ol className="mt-2 list-decimal space-y-1 rounded border border-[#161e2b] bg-[#050608] py-2 pl-6 pr-3 text-[11px] text-slate-300">
                  <li>
                    Install <strong>Dante Virtual Soundcard</strong> (in ASIO mode) or your USB console driver (X32/Wing/Focusrite/RME) on this Windows PC.
                  </li>
                  <li>
                    For calibrated SPL, play a 94 dB SPL 1 kHz calibrator tone (or compare against an external SPL meter) and adjust the <strong>Cal Offset (dB)</strong> below.
                  </li>
                </ol>
              </div>

              <div className="space-y-2">
                {snapshot.audioRoutes.map((rt) => (
                  <div
                    key={rt.id}
                    className="grid grid-cols-1 items-center gap-2 rounded border border-[#18202c] bg-[#080b10] p-2.5 text-xs sm:grid-cols-4"
                  >
                    <input
                      type="text"
                      defaultValue={rt.channelLabel}
                      onBlur={(e) =>
                        onSaveAudioRoute({ ...rt, channelLabel: e.target.value })
                      }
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
                        onChange={(e) =>
                          onSaveAudioRoute({ ...rt, enabled: e.target.checked })
                        }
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
                />
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#18202c] px-5 py-3">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="flex items-center gap-1.5 rounded border border-[#232d3d] bg-[#111620] px-3 py-1.5 text-xs text-slate-200 hover:bg-[#1a2230] disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="flex items-center gap-1.5 rounded border border-sky-500/40 bg-sky-500/20 px-4 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
            >
              Next Step <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={finishing}
              onClick={() => void completeSetup()}
              className="flex items-center gap-1.5 rounded border border-emerald-500/40 bg-emerald-500/20 px-4 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30"
            >
              <Check className="h-3.5 w-3.5" />
              {finishing ? 'Launching...' : 'Finish & Launch Dashboard'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
