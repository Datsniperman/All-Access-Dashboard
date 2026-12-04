import { useState } from 'react';
import { Crown, Delete, KeyRound, ShieldCheck, X } from 'lucide-react';
import type { OperatorAccount } from '@all-access/protocol';

interface OperatorAuthModalProps {
  operators: OperatorAccount[];
  required: boolean;
  currentOperator?: OperatorAccount | null;
  preferAdmin?: boolean;
  onLogin: (username: string, pin: string) => Promise<OperatorAccount>;
  onChangePin?: (currentPin: string, newPin: string) => Promise<void>;
  onClose?: () => void;
}

export function OperatorAuthModal({
  operators,
  required,
  currentOperator,
  preferAdmin = false,
  onLogin,
  onChangePin,
  onClose,
}: OperatorAuthModalProps) {
  const defaultOp = preferAdmin
    ? operators.find((o) => o.role === 'admin')?.username ?? 'admin'
    : operators[0]?.username ?? 'admin';

  const [mode, setMode] = useState<'login' | 'change_pin'>('login');
  const [selectedUser, setSelectedUser] = useState(defaultOp);
  const [pin, setPin] = useState('');
  const [curPin, setCurPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (overridePin?: string) => {
    const code = overridePin ?? pin;
    if (!code) {
      setError('Enter operator PIN');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onLogin(selectedUser, code);
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid PIN');
      setPin('');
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div className="studio-card w-full max-w-md rounded-2xl p-5">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/35 bg-sky-500/15 text-sky-300">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                {preferAdmin ? 'Admin Authentication Required' : 'Station Operator Access'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {preferAdmin
                  ? 'Backend edits, integrations & system structure require an Admin account.'
                  : 'Default PINs — Admin: 1234 · FOH: 2222 · TD: 3333 · Stage: 0000'}
              </p>
            </div>
          </div>
          {!required && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {currentOperator && onChangePin && (
          <div className="mt-3 flex gap-1.5 rounded-lg border border-white/[0.06] bg-black/30 p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setSuccess(null);
              }}
              className={`flex-1 rounded-md py-1 font-medium ${
                mode === 'login' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              Switch Station User
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('change_pin');
                setError(null);
                setSuccess(null);
              }}
              className={`flex-1 rounded-md py-1 font-medium ${
                mode === 'change_pin'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Change My PIN (@{currentOperator.username})
            </button>
          </div>
        )}

        {mode === 'change_pin' ? (
          <form onSubmit={(e) => void handleChangeOwnPin(e)} className="mt-4 space-y-3 text-xs">
            <label className="block space-y-1">
              <span className="text-slate-400">Current PIN</span>
              <input
                type="password"
                required
                value={curPin}
                onChange={(e) => setCurPin(e.target.value)}
                className="studio-input w-full px-3 py-2 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-slate-400">New PIN (min 4 characters)</span>
              <input
                type="password"
                required
                minLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                className="studio-input w-full px-3 py-2 font-mono"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-emerald-500/20 py-2 font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30 disabled:opacity-50"
            >
              Update My PIN
            </button>
          </form>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {operators.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => {
                    setSelectedUser(op.username);
                    setError(null);
                  }}
                  className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-all ${
                    selectedUser === op.username
                      ? 'border-sky-400/60 bg-sky-500/15 shadow-[0_0_16px_rgba(56,189,248,0.12)]'
                      : 'border-white/[0.06] bg-white/[0.02] hover:border-white/20'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="text-xs font-semibold text-slate-100">{op.displayName}</span>
                    {op.role === 'admin' && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                  </div>
                  <span
                    className={`font-mono text-[10px] uppercase ${
                      op.role === 'admin'
                        ? 'text-amber-300'
                        : op.role === 'operator'
                          ? 'text-sky-300'
                          : op.role === 'audio'
                            ? 'text-purple-300'
                            : 'text-emerald-300'
                    }`}
                  >
                    {op.role}
                  </span>
                </button>
              ))}
            </div>

            <div className="studio-inset mt-4 flex items-center justify-between rounded-xl px-3 py-2.5">
              <KeyRound className="h-4 w-4 text-slate-500" />
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submit();
                }}
                placeholder="Enter PIN"
                className="w-full bg-transparent px-3 text-center font-mono text-lg tracking-[0.4em] text-slate-100 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="text-slate-400 hover:text-slate-100"
                title="Backspace"
              >
                <Delete className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-sm font-semibold">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'].map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (k === 'C') setPin('');
                    else if (k === 'OK') void submit();
                    else pushDigit(k);
                  }}
                  className={`rounded-xl border py-2.5 transition-colors ${
                    k === 'OK'
                      ? 'border-sky-400/50 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                      : 'border-white/[0.06] bg-white/[0.03] text-slate-200 hover:bg-white/[0.08]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </>
        )}

        {error && (
          <div className="mt-3 rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-1.5 text-center text-xs text-red-200">
            {error}
          </div>
        )}
        {success && (
          <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-1.5 text-center text-xs text-emerald-200">
            {success}
          </div>
        )}
      </div>
    </div>
  );
}
