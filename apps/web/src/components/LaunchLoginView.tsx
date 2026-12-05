import { useMemo, useState } from 'react';
import {
  Activity,
  Crown,
  Delete,
  KeyRound,
  LayoutDashboard,
  Radio,
  Search,
  Server,
  ShieldCheck,
  UserPlus,
  Wifi,
} from 'lucide-react';
import type { DashboardPreset, OperatorAccount, SystemSnapshot } from '@all-access/protocol';
import type { ConnectionState } from '../hooks/useDashboardState';

interface LaunchLoginViewProps {
  snapshot: SystemSnapshot | null;
  connectionState: ConnectionState;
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
      setError('Enter your operator PIN to unlock console');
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
    <div className="flex min-h-screen w-full items-center justify-center p-3 sm:p-6">
      <div className="studio-card grid w-full max-w-4xl overflow-hidden rounded-3xl border border-cyan-500/20 lg:grid-cols-5">
        {/* Left Mission-Control Telemetry Pane */}
        <div className="flex flex-col justify-between gap-6 border-b border-white/[0.07] bg-[#07090f] p-6 lg:col-span-2 lg:border-b-0 lg:border-r">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 font-mono text-sm font-black text-cyan-200">
                  AA
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-400">
                    All Access Telemetry
                  </div>
                  <div className="text-sm font-bold text-slate-100">
                    {snapshot?.orgSettings.organizationName ?? 'Broadcast Console'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenHostModal}
                className="touch-chip flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 font-mono text-[11px] text-cyan-200 hover:bg-white/[0.08]"
              >
                <Server className="h-3.5 w-3.5" />
                Host
              </button>
            </div>

            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-white">
                Console Access Gate
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Sign in with your station account or create a personal profile. Your assigned saved dashboard, audio routing view, and crew presence sync immediately upon sign-in.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="studio-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 text-slate-400">
                <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                Core Bus Status
              </span>
              <span className="font-mono text-[11px] font-bold uppercase text-emerald-300">
                {connectionState === 'connected' ? 'ONLINE' : connectionState}
              </span>
            </div>
            <div className="studio-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 text-slate-400">
                <Radio className="h-3.5 w-3.5 text-cyan-400" />
                Active Venues
              </span>
              <span className="font-mono text-[11px] font-bold text-slate-200">
                {snapshot?.rooms.length ?? 0} rooms
              </span>
            </div>
            <div className="studio-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 text-slate-400">
                <LayoutDashboard className="h-3.5 w-3.5 text-amber-300" />
                Saved Dashboards
              </span>
              <span className="font-mono text-[11px] font-bold text-slate-200">
                {presets.length} views
              </span>
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 font-mono text-[10px] text-slate-400">
              <Activity className="mr-1 inline h-3 w-3 text-cyan-300" />
              Default PINs — Admin: 1234 · FOH: 2222 · TD: 3333 · Stage: 0000
            </div>
          </div>
        </div>

        {/* Right Sign-In & Personal Account Creation Panel */}
        <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-3">
          <div>
            <div className="flex gap-1.5 rounded-full border border-white/10 bg-black/50 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`touch-chip min-h-[40px] flex-1 rounded-full font-semibold transition-all ${
                  mode === 'login'
                    ? 'bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/45'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Operator Sign-In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`touch-chip min-h-[40px] flex-1 rounded-full font-semibold transition-all ${
                  mode === 'register'
                    ? 'bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/45'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            {mode === 'login' ? (
              <div className="mt-4 space-y-3.5">
                {operators.length > 6 && (
                  <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/40 px-3 py-2">
                    <Search className="h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter crew accounts..."
                      className="w-full bg-transparent text-xs text-slate-100 focus:outline-none"
                    />
                  </div>
                )}

                {operators.length === 0 ? (
                  <div className="studio-inset rounded-2xl p-4 text-center text-xs text-slate-400">
                    Connecting to All Access Core Server… Tap <strong>Host</strong> if running on LAN/Android.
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
                          className={`touch-chip flex flex-col items-start justify-center rounded-2xl border px-3 py-2 text-left ${
                            active
                              ? 'border-cyan-400/70 bg-cyan-500/15 shadow-[0_0_20px_rgba(34,211,238,0.14)]'
                              : 'border-white/[0.08] bg-white/[0.03] hover:border-white/20'
                          }`}
                        >
                          <div className="flex w-full items-center justify-between gap-1">
                            <span className="truncate text-xs font-bold text-slate-100">
                              {op.displayName}
                            </span>
                            {op.role === 'admin' && (
                              <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                            )}
                          </div>
                          <div className="mt-0.5 flex w-full items-center justify-between gap-1 font-mono text-[9px] uppercase">
                            <span
                              className={
                                op.role === 'admin'
                                  ? 'text-amber-300'
                                  : op.role === 'operator'
                                    ? 'text-cyan-300'
                                    : op.role === 'audio'
                                      ? 'text-purple-300'
                                      : 'text-emerald-300'
                              }
                            >
                              @{op.username} · {op.role}
                            </span>
                            {def && <span className="truncate text-slate-500">{def.name}</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="studio-inset flex items-center justify-between rounded-2xl px-3.5 py-2.5">
                  <KeyRound className="h-4 w-4 text-cyan-400" />
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void submitLogin();
                    }}
                    placeholder="Enter PIN"
                    className="w-full bg-transparent px-3 text-center font-mono text-lg tracking-[0.35em] text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setPin((p) => p.slice(0, -1))}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <Delete className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 font-mono text-base font-bold">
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
                      className={`touch-chip min-h-[48px] rounded-2xl border transition-transform ${
                        k === 'GO'
                          ? 'border-cyan-400/60 bg-cyan-500/25 text-cyan-100 hover:bg-cyan-500/35'
                          : 'border-white/[0.08] bg-white/[0.04] text-slate-200 hover:bg-white/[0.09]'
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
                    <span className="text-slate-400">Username</span>
                    <input
                      type="text"
                      required
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="e.g., cam1"
                      className="studio-input min-h-[44px] w-full px-3 font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400">Display Name</span>
                    <input
                      type="text"
                      value={regDisplayName}
                      onChange={(e) => setRegDisplayName(e.target.value)}
                      placeholder="e.g., Jordan (Camera 1)"
                      className="studio-input min-h-[44px] w-full px-3"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1">
                    <span className="text-slate-400">PIN (min 4 chars)</span>
                    <input
                      type="password"
                      inputMode="numeric"
                      required
                      minLength={4}
                      value={regPin}
                      onChange={(e) => setRegPin(e.target.value)}
                      placeholder="••••"
                      className="studio-input min-h-[44px] w-full px-3 font-mono"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-slate-400">Default Saved Dashboard</span>
                    <select
                      value={regPresetId}
                      onChange={(e) => setRegPresetId(e.target.value)}
                      className="studio-input min-h-[44px] w-full px-3 text-xs"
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
                  className="touch-chip flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-cyan-500/25 text-xs font-bold text-cyan-100 ring-1 ring-cyan-400/50 hover:bg-cyan-500/35 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  Create Account & Launch Saved Dashboard
                </button>
              </form>
            )}
          </div>

          {error && (
            <div className="mt-3 rounded-xl border border-red-500/40 bg-red-950/50 px-3 py-2 text-center text-xs text-red-200">
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5" />
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
