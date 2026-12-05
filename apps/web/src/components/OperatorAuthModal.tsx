import { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Crown,
  Delete,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { DashboardPreset, OperatorAccount } from '@all-access/protocol';

interface OperatorAuthModalProps {
  operators: OperatorAccount[];
  presets?: DashboardPreset[];
  activePresetId?: string;
  required: boolean;
  currentOperator?: OperatorAccount | null;
  preferAdmin?: boolean;
  initialTab?: 'login' | 'register' | 'dashboards' | 'change_pin';
  onLogin: (username: string, pin: string) => Promise<OperatorAccount>;
  onRegister?: (input: {
    username: string;
    displayName: string;
    pin: string;
    defaultPresetId?: string | null;
  }) => Promise<OperatorAccount>;
  onLogout?: () => Promise<void>;
  onChangePin?: (currentPin: string, newPin: string) => Promise<void>;
  onSelectDashboard?: (presetId: string, syncGlobally?: boolean) => void;
  onSetDefaultDashboard?: (presetId: string) => Promise<void>;
  onSaveCurrentAsPersonal?: (name: string) => Promise<void>;
  onDeleteDashboard?: (presetId: string) => Promise<void>;
  onClose?: () => void;
}

export function OperatorAuthModal({
  operators,
  presets = [],
  activePresetId,
  required,
  currentOperator,
  preferAdmin = false,
  initialTab = 'login',
  onLogin,
  onRegister,
  onLogout,
  onChangePin,
  onSelectDashboard,
  onSetDefaultDashboard,
  onSaveCurrentAsPersonal,
  onDeleteDashboard,
  onClose,
}: OperatorAuthModalProps) {
  const defaultOp = preferAdmin
    ? operators.find((o) => o.role === 'admin')?.username ?? 'admin'
    : currentOperator?.username ?? operators[0]?.username ?? 'admin';

  const [mode, setMode] = useState<'login' | 'register' | 'dashboards' | 'change_pin'>(
    initialTab === 'dashboards' && currentOperator ? 'dashboards' : initialTab,
  );
  const [selectedUser, setSelectedUser] = useState(defaultOp);
  const [userSearch, setUserSearch] = useState('');
  const [pin, setPin] = useState('');

  // Create Account form
  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regPin, setRegPin] = useState('');
  const [regPresetId, setRegPresetId] = useState<string>(activePresetId ?? presets[0]?.id ?? '');

  // Change PIN form
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');

  // Quick personal dashboard name
  const [newDashName, setNewDashName] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const filteredOperators = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return operators;
    return operators.filter(
      (o) =>
        o.username.toLowerCase().includes(q) ||
        o.displayName.toLowerCase().includes(q) ||
        o.role.toLowerCase().includes(q),
    );
  }, [operators, userSearch]);

  const presetMap = useMemo(() => new Map(presets.map((p) => [p.id, p])), [presets]);
  const personalDashboards = useMemo(
    () =>
      presets.filter((p) =>
        currentOperator ? p.ownerId === currentOperator.id : Boolean(p.ownerId),
      ),
    [presets, currentOperator],
  );
  const sharedDashboards = useMemo(() => presets.filter((p) => !p.ownerId), [presets]);

  const submitLogin = async (overridePin?: string) => {
    const code = overridePin ?? pin;
    if (!selectedUser.trim()) {
      setError('Select or enter a username');
      return;
    }
    if (!code) {
      setError('Enter account PIN');
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await onLogin(selectedUser.trim(), code);
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid username or PIN');
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRegister) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await onRegister({
        username: regUsername,
        displayName: regDisplayName || regUsername,
        pin: regPin,
        defaultPresetId: regPresetId || null,
      });
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create account');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeOwnPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onChangePin) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await onChangePin(curPin, newPin);
      setSuccess('Your PIN has been updated cleanly.');
      setCurPin('');
      setNewPin('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change PIN');
    } finally {
      setBusy(false);
    }
  };

  const pushDigit = (d: string) => {
    if (pin.length >= 8) return;
    setPin((prev) => `${prev}${d}`);
    setError(null);
  };

  const handleCreateQuickDash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveCurrentAsPersonal || !newDashName.trim()) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await onSaveCurrentAsPersonal(newDashName.trim());
      setSuccess(`Saved personal dashboard "${newDashName.trim()}".`);
      setNewDashName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save dashboard');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-2 backdrop-blur-md sm:items-center sm:p-4">
      <div className="studio-card glass-modal-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[28px] p-4 sm:p-5">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-sky-500/35 bg-sky-500/15 text-sky-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                {preferAdmin
                  ? 'Admin Authentication Required'
                  : mode === 'dashboards'
                    ? 'Accounts & Saved Dashboards'
                    : 'User Accounts & Station Sign-In'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {preferAdmin
                  ? 'Backend edits, integrations & shared layouts require an Admin account.'
                  : currentOperator
                    ? `Signed in as ${currentOperator.displayName} (@${currentOperator.username})`
                    : 'Sign in to load your saved dashboard, or create a personal account.'}
              </p>
            </div>
          </div>
          {!required && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.05] text-slate-300 active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Floating Pill Mode Switcher */}
        <div className="mt-3 flex gap-1 overflow-x-auto rounded-full border border-white/[0.08] bg-black/40 p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setSuccess(null);
            }}
            className={`min-h-[38px] flex-1 whitespace-nowrap rounded-full px-3 font-medium transition-all ${
              mode === 'login' ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/40' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          {onRegister && !preferAdmin && (
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
                setSuccess(null);
              }}
              className={`min-h-[38px] flex-1 whitespace-nowrap rounded-full px-3 font-medium transition-all ${
                mode === 'register'
                  ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          )}
          {presets.length > 0 && !preferAdmin && (
            <button
              type="button"
              onClick={() => {
                setMode('dashboards');
                setError(null);
                setSuccess(null);
              }}
              className={`min-h-[38px] flex-1 whitespace-nowrap rounded-full px-3 font-medium transition-all ${
                mode === 'dashboards'
                  ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Dashboards ({presets.length})
            </button>
          )}
          {currentOperator && onChangePin && (
            <button
              type="button"
              onClick={() => {
                setMode('change_pin');
                setError(null);
                setSuccess(null);
              }}
              className={`min-h-[38px] flex-1 whitespace-nowrap rounded-full px-3 font-medium transition-all ${
                mode === 'change_pin'
                  ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-400/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              My PIN
            </button>
          )}
        </div>

        {mode === 'dashboards' && (
          <div className="mt-4 space-y-3 text-xs">
            {currentOperator && onSaveCurrentAsPersonal && (
              <form onSubmit={(e) => void handleCreateQuickDash(e)} className="flex gap-2">
                <input
                  type="text"
                  value={newDashName}
                  onChange={(e) => setNewDashName(e.target.value)}
                  placeholder="Save current layout as personal dashboard..."
                  className="studio-input min-h-[44px] flex-1 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy || !newDashName.trim()}
                  className="flex min-h-[44px] items-center gap-1 rounded-xl border border-sky-400/40 bg-sky-500/20 px-3.5 font-semibold text-sky-100 disabled:opacity-40"
                >
                  <Plus className="h-4 w-4" />
                  Save
                </button>
              </form>
            )}

            {personalDashboards.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-sky-300">
                  <Bookmark className="h-3.5 w-3.5" />
                  My Personal Dashboards
                </div>
                {personalDashboards.map((p) => {
                  const isActive = activePresetId === p.id;
                  const isDefaultLogin = currentOperator?.defaultPresetId === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 ${
                        isActive
                          ? 'border-sky-400/60 bg-sky-500/15'
                          : 'border-white/10 bg-white/[0.03]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDashboard?.(p.id, false);
                          onClose?.();
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                          <span className="truncate">{p.name}</span>
                          {isActive && (
                            <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] text-emerald-300">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[10px] text-slate-400">
                          {p.widgets.length} widgets · Owner: {p.ownerName ?? currentOperator?.displayName ?? 'You'}
                        </div>
                      </button>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {currentOperator && onSetDefaultDashboard && (
                          <button
                            type="button"
                            onClick={() => void onSetDefaultDashboard(p.id)}
                            className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                              isDefaultLogin
                                ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                                : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-amber-300'
                            }`}
                            title="Load automatically when I log in"
                          >
                            <Star className="h-4 w-4" />
                          </button>
                        )}
                        {onDeleteDashboard && (
                          <button
                            type="button"
                            onClick={() => void onDeleteDashboard(p.id)}
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-400 hover:text-red-300"
                            title="Delete saved dashboard"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-slate-400">
                <LayoutDashboard className="h-3.5 w-3.5" />
                Team & Shared Presets
              </div>
              {sharedDashboards.map((p) => {
                const isActive = activePresetId === p.id;
                const isDefaultLogin = currentOperator?.defaultPresetId === p.id;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-2.5 ${
                      isActive
                        ? 'border-sky-400/60 bg-sky-500/15'
                        : 'border-white/10 bg-white/[0.03]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectDashboard?.(p.id, false);
                        onClose?.();
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                        <span className="truncate">{p.name}</span>
                        {isActive && (
                          <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] text-emerald-300">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">{p.description}</div>
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {currentOperator && onSetDefaultDashboard && (
                        <button
                          type="button"
                          onClick={() => void onSetDefaultDashboard(p.id)}
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
                            isDefaultLogin
                              ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                              : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-amber-300'
                          }`}
                          title="Set as my login default dashboard"
                        >
                          <Star className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDashboard?.(p.id, currentOperator?.role === 'admin');
                          onClose?.();
                        }}
                        className="flex h-9 items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/15 px-2.5 text-[11px] font-semibold text-sky-200"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Use
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {currentOperator && onLogout && (
              <button
                type="button"
                onClick={() => {
                  void onLogout();
                  setMode('login');
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-red-500/30 bg-red-500/10 font-semibold text-red-200 hover:bg-red-500/20"
              >
                <LogOut className="h-4 w-4" />
                Sign Out (@{currentOperator.username})
              </button>
            )}
          </div>
        )}

        {mode === 'register' && (
          <form onSubmit={(e) => void submitRegister(e)} className="mt-4 space-y-3 text-xs">
            <div className="rounded-2xl border border-sky-500/25 bg-sky-500/10 p-3 text-[11px] text-sky-100">
              Create your own personal account to save custom dashboards and automatically load your preferred layout whenever you sign in from desktop, tablet, or phone.
            </div>
            <label className="block space-y-1">
              <span className="text-slate-400">Username</span>
              <input
                type="text"
                required
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                placeholder="e.g., cam1 or connor"
                className="studio-input min-h-[44px] w-full px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">Display Name</span>
              <input
                type="text"
                value={regDisplayName}
                onChange={(e) => setRegDisplayName(e.target.value)}
                placeholder="e.g., Connor - Stage Left"
                className="studio-input min-h-[44px] w-full px-3 py-2"
              />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-slate-400">PIN (min 4 characters)</span>
                <input
                  type="password"
                  inputMode="numeric"
                  required
                  minLength={4}
                  value={regPin}
                  onChange={(e) => setRegPin(e.target.value)}
                  placeholder="••••"
                  className="studio-input min-h-[44px] w-full px-3 py-2 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-400">Default Saved Dashboard</span>
                <select
                  value={regPresetId}
                  onChange={(e) => setRegPresetId(e.target.value)}
                  className="studio-input min-h-[44px] w-full px-3 py-2 text-xs"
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
              disabled={busy}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-sky-500/25 font-semibold text-sky-100 ring-1 ring-sky-400/50 hover:bg-sky-500/35 disabled:opacity-50"
            >
              <UserPlus className="h-4 w-4" />
              Create Account & Load Dashboard
            </button>
          </form>
        )}

        {mode === 'change_pin' && (
          <form onSubmit={(e) => void handleChangeOwnPin(e)} className="mt-4 space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-400">Current PIN</span>
              <input
                type="password"
                inputMode="numeric"
                required
                value={curPin}
                onChange={(e) => setCurPin(e.target.value)}
                className="studio-input min-h-[44px] w-full px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">New PIN (min 4 characters)</span>
              <input
                type="password"
                inputMode="numeric"
                required
                minLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="studio-input min-h-[44px] w-full px-3 py-2 font-mono"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[48px] w-full rounded-2xl bg-emerald-500/20 py-2 font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30 disabled:opacity-50"
            >
              Update My PIN
            </button>
          </form>
        )}

        {mode === 'login' && (
          <>
            {operators.length > 6 && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search team accounts..."
                  className="w-full bg-transparent text-xs text-slate-100 focus:outline-none"
                />
              </div>
            )}

            <div className="mt-4 grid max-h-44 grid-cols-2 gap-2 overflow-y-auto pr-0.5">
              {filteredOperators.map((op) => {
                const defaultDash = op.defaultPresetId ? presetMap.get(op.defaultPresetId) : null;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => {
                      setSelectedUser(op.username);
                      setError(null);
                    }}
                    className={`flex min-h-[54px] flex-col items-start justify-center rounded-2xl border px-3 py-2 text-left transition-all active:scale-[0.98] ${
                      selectedUser === op.username
                        ? 'border-sky-400/70 bg-sky-500/15 shadow-[0_0_16px_rgba(56,189,248,0.12)]'
                        : 'border-white/[0.08] bg-white/[0.03] hover:border-white/20'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="truncate text-xs font-semibold text-slate-100">
                        {op.displayName}
                      </span>
                      {op.role === 'admin' && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                    </div>
                    <div className="mt-0.5 flex w-full items-center justify-between gap-1 font-mono text-[9px] uppercase">
                      <span
                        className={
                          op.role === 'admin'
                            ? 'text-amber-300'
                            : op.role === 'operator'
                              ? 'text-sky-300'
                              : op.role === 'audio'
                                ? 'text-purple-300'
                                : 'text-emerald-300'
                        }
                      >
                        {op.role}
                      </span>
                      {defaultDash && (
                        <span className="truncate text-slate-400">{defaultDash.name}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="studio-inset mt-3.5 flex items-center justify-between rounded-2xl px-3.5 py-3">
              <KeyRound className="h-4 w-4 text-slate-400" />
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitLogin();
                }}
                placeholder="Enter PIN (Admin 1234)"
                className="w-full bg-transparent px-3 text-center font-mono text-lg tracking-[0.35em] text-slate-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-slate-100"
                title="Backspace"
              >
                <Delete className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-base font-semibold">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'].map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (k === 'C') setPin('');
                    else if (k === 'OK') void submitLogin();
                    else pushDigit(k);
                  }}
                  className={`min-h-[48px] rounded-2xl border transition-transform active:scale-95 ${
                    k === 'OK'
                      ? 'border-sky-400/50 bg-sky-500/25 text-sky-100 hover:bg-sky-500/35'
                      : 'border-white/[0.08] bg-white/[0.04] text-slate-200 hover:bg-white/[0.09]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </>
        )}

        {error && (
          <div className="mt-3 rounded-xl border border-red-500/40 bg-red-950/40 px-3 py-2 text-center text-xs text-red-200">
            {error}
          </div>
        )}
        {success && (
          <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-center text-xs text-emerald-200">
            {success}
          </div>
        )}
      </div>
    </div>
  );
}
