import { useMemo, useState } from 'react';
import {
  Activity,
  Crown,
  Delete,
  KeyRound,
  LayoutDashboard,
  Palette,
  Radio,
  Search,
  Server,
  ShieldCheck,
  UserPlus,
  Wifi,
} from 'lucide-react';
import type { DashboardPreset, OperatorAccount, SystemSnapshot } from '@all-access/protocol';
import type { ConnectionState } from '../hooks/useDashboardState';
import { LIQUID_THEMES, type LiquidThemeId } from '../lib/themes';
import { LiquidBackdrop } from './LiquidBackdrop';

interface LaunchLoginViewProps {
  snapshot: SystemSnapshot | null;
  connectionState: ConnectionState;
  themeId: LiquidThemeId;
  onChangeTheme: (id: LiquidThemeId) => void;
  onLogin: (username: string, pin: string) => Promise<OperatorAccount>;
  onRegister: (input: {
    username: string;
    displayName: string;
    pin: string;
    defaultPresetId?: string | null;
  }) => Promise<OperatorAccount>;
  onOpenHostModal: () => void;
}

export function LaunchLoginView({
  snapshot,
  connectionState,
  themeId,
  onChangeTheme,
  onLogin,
  onRegister,
  onOpenHostModal,
}: LaunchLoginViewProps) {
  const operators = snapshot?.operators ?? [];
  const presets: DashboardPreset[] = snapshot?.presets ?? [];

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [selectedUser, setSelectedUser] = useState<string>(operators[0]?.username ?? 'admin');
  const [search, setSearch] = useState('');
  const [pin, setPin] = useState('');

  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regPin, setRegPin] = useState('');
  const [regPresetId, setRegPresetId] = useState<string>(presets[0]?.id ?? 'preset-foh-audio');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const presetById = useMemo(() => new Map(presets.map((p) => [p.id, p])), [presets]);
  const filteredOps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return operators;
    return operators.filter(
      (o) =>
        o.username.toLowerCase().includes(q) ||
        o.displayName.toLowerCase().includes(q) ||
        o.role.toLowerCase().includes(q),
    );
  }, [operators, search]);

  const effectiveSelected =
    operators.some((o) => o.username === selectedUser) ? selectedUser : (operators[0]?.username ?? 'admin');

  const submitLogin = async (overridePin?: string) => {
    const code = overridePin ?? pin;
    if (!effectiveSelected) return;
    if (!code) {
      setError('Enter your account PIN to enter');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onLogin(effectiveSelected, code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username or PIN');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onRegister({
        username: regUsername,
        displayName: regDisplayName || regUsername,
        pin: regPin,
        defaultPresetId: regPresetId || null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account');
    } finally {
      setBusy(false);
    }
  };

  const pushDigit = (d: string) => {
    if (pin.length >= 8) return;
    setPin((p) => `${p}${d}`);
    setError(null);
  };

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center p-3 sm:p-6">
      <LiquidBackdrop />

      <div className="studio-card glass-enter grid w-full max-w-4xl overflow-hidden rounded-[28px] lg:grid-cols-5">
        {/* Left Liquid Glass Overview & Theme Switcher */}
        <div className="flex flex-col justify-between gap-6 border-b border-white/[0.1] bg-white/[0.03] p-6 lg:col-span-2 lg:border-b-0 lg:border-r">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/25 bg-white/10 font-mono text-sm font-black text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
                  AA
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-widest text-white/60">
                    All Access
                  </div>
                  <div className="text-sm font-bold text-white">
                    {snapshot?.orgSettings.organizationName ?? 'Live Sanctuary'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenHostModal}
                className="liquid-btn touch-chip flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white"
              >
                <Server className="h-3.5 w-3.5 text-sky-300" />
                Host
              </button>
            </div>

            <div>
              <h1 className="bg-gradient-to-br from-white via-white to-white/65 bg-clip-text text-2xl font-bold tracking-tight text-transparent">
                Welcome Back
              </h1>
              <p className="mt-1.5 text-xs leading-relaxed text-white/65">
                Sign in with your crew profile or create a personal station account. Your saved dashboard, console mirror, and cue workspace unlock immediately.
              </p>
            </div>

            {/* Live Theme Selector Pills */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white/70">
                <Palette className="h-3.5 w-3.5" />
                <span>Liquid Glass Theme</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {LIQUID_THEMES.map((t) => {
                  const selected = themeId === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => onChangeTheme(t.id)}
                      className={`touch-chip flex min-h-[38px] items-center gap-2 rounded-2xl border px-2.5 text-left text-[11px] font-medium transition-all ${
                        selected
                          ? 'border-white/40 bg-white/15 text-white shadow-[0_0_16px_rgba(255,255,255,0.12)]'
                          : 'border-white/10 bg-white/[0.04] text-white/65 hover:bg-white/[0.08]'
                      }`}
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/40"
                        style={{
                          background: `linear-gradient(135deg, ${t.swatch[0]}, ${t.swatch[1]})`,
                        }}
                      />
                      <span className="truncate">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="studio-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 text-white/65">
                <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                Server Link
              </span>
              <span className="font-mono text-[11px] font-bold uppercase text-emerald-300">
                {connectionState === 'connected' ? 'CONNECTED' : connectionState}
              </span>
            </div>
            <div className="studio-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 text-white/65">
                <Radio className="h-3.5 w-3.5 text-sky-300" />
                Rooms & Views
              </span>
              <span className="font-mono text-[11px] font-semibold text-white/90">
                {snapshot?.rooms.length ?? 0} rooms · {presets.length} saved
              </span>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-white/65">
              <Activity className="mr-1.5 inline h-3.5 w-3.5 text-sky-300" />
              PINs — Admin: 1234 · FOH: 2222 · TD: 3333 · Stage: 0000
            </div>
          </div>
        </div>

        {/* Right Sign-In & Registration Surface */}
        <div className="flex flex-col justify-between p-5 sm:p-7 lg:col-span-3">
          <div>
            <div className="floating-dock flex gap-1 rounded-full p-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`touch-chip min-h-[40px] flex-1 rounded-full font-semibold transition-all ${
                  mode === 'login'
                    ? 'bg-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`touch-chip min-h-[40px] flex-1 rounded-full font-semibold transition-all ${
                  mode === 'register'
                    ? 'bg-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {mode === 'login' ? (
              <div className="mt-4 space-y-3.5">
                {operators.length > 6 && (
                  <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-black/25 px-3.5 py-2">
                    <Search className="h-4 w-4 text-white/50" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Find station account..."
                      className="w-full bg-transparent text-xs text-white focus:outline-none"
                    />
                  </div>
                )}

                {operators.length === 0 ? (
                  <div className="studio-inset rounded-2xl p-5 text-center text-xs text-white/65">
                    Connecting to host server… Tap <strong>Host</strong> to scan LAN devices.
                  </div>
                ) : (
                  <div className="grid max-h-40 grid-cols-2 gap-2 overflow-y-auto pr-0.5">
                    {filteredOps.map((op) => {
                      const def = op.defaultPresetId ? presetById.get(op.defaultPresetId) : null;
                      const active = effectiveSelected === op.username;
                      return (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => {
                            setSelectedUser(op.username);
                            setError(null);
                          }}
                          className={`touch-chip flex flex-col items-start justify-center rounded-2xl border px-3.5 py-2 text-left transition-all ${
                            active
                              ? 'border-white/40 bg-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_20px_-8px_var(--lg-accent-glow)]'
                              : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.09]'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span className="truncate text-xs font-semibold text-white">
                              {op.displayName}
                            </span>
                            {op.role === 'admin' && (
                              <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                            )}
                          </div>
                          <div className="mt-0.5 flex w-full items-center justify-between gap-1 font-mono text-[9px] uppercase text-white/55">
                            <span>@{op.username} · {op.role}</span>
                            {def && <span className="truncate text-white/75">{def.name}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="studio-inset flex items-center justify-between rounded-2xl px-4 py-2.5">
                  <KeyRound className="h-4 w-4 text-white/50" />
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void submitLogin();
                    }}
                    placeholder="Enter PIN"
                    className="w-full bg-transparent px-3 text-center font-mono text-lg tracking-[0.38em] text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setPin((p) => p.slice(0, -1))}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-white/50 hover:bg-white/10 hover:text-white"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono text-base font-semibold">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'GO'].map((k) => (
                    <button
                      key={k}
                      type="button"
                      disabled={busy || operators.length === 0}
                      onClick={() => {
                        if (k === 'C') setPin('');
                        else if (k === 'GO') void submitLogin();
                        else pushDigit(k);
                      }}
                      className={`liquid-btn touch-chip min-h-[48px] rounded-2xl border ${
                        k === 'GO'
                          ? 'border-white/35 bg-white/25 text-white'
                          : 'border-white/10 bg-white/[0.06] text-white/90 hover:bg-white/[0.12]'
                      }`}
                    >
                      {k === 'GO' ? (busy ? '...' : 'Unlock') : k}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void submitRegister(e)} className="mt-4 space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-white/70">Username</span>
                    <input
                      type="text"
                      required
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="e.g., cam1"
                      className="studio-input min-h-[44px] w-full px-3.5 font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-white/70">Display Name</span>
                    <input
                      type="text"
                      value={regDisplayName}
                      onChange={(e) => setRegDisplayName(e.target.value)}
                      placeholder="e.g., Jordan - Camera 1"
                      className="studio-input min-h-[44px] w-full px-3.5"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-white/70">PIN (min 4 digits)</span>
                    <input
                      type="password"
                      inputMode="numeric"
                      required
                      minLength={4}
                      value={regPin}
                      onChange={(e) => setRegPin(e.target.value)}
                      placeholder="••••"
                      className="studio-input min-h-[44px] w-full px-3.5 font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-white/70">Default Saved Dashboard</span>
                    <select
                      value={regPresetId}
                      onChange={(e) => setRegPresetId(e.target.value)}
                      className="studio-input min-h-[44px] w-full px-3.5 text-xs"
                    >
                      {presets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={busy || !snapshot}
                  className="liquid-btn touch-chip flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-white/30 bg-white/20 text-xs font-bold text-white disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  Create Account & Enter
                </button>
              </form>
            )}
          </div>

          {error && (
            <div className="mt-3 rounded-2xl border border-red-400/40 bg-red-500/20 px-3 py-2 text-center text-xs text-red-100">
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
