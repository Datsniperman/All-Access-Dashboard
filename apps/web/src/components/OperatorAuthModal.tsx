import { useState } from 'react';
import { Delete, KeyRound, ShieldCheck, X } from 'lucide-react';
import type { OperatorAccount } from '@all-access/protocol';

interface OperatorAuthModalProps {
  operators: OperatorAccount[];
  required: boolean;
  onLogin: (username: string, pin: string) => Promise<OperatorAccount>;
  onClose?: () => void;
}

export function OperatorAuthModal({
  operators,
  required,
  onLogin,
  onClose,
}: OperatorAuthModalProps) {
  const [selectedUser, setSelectedUser] = useState(operators[0]?.username ?? 'admin');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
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

  const pushDigit = (d: string) => {
    if (pin.length >= 8) return;
    const next = `${pin}${d}`;
    setPin(next);
    setError(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-[#1e2633] bg-[#0b0e14] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#18202c] pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-sky-400" />
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                Operator Sign-In
              </h2>
              <p className="text-[11px] text-slate-400">
                Select station account and enter PIN (default Admin PIN: 1234).
              </p>
            </div>
          </div>
          {!required && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#232d3d] p-1 text-slate-400 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Operator Selector Pills */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {operators.map((op) => (
            <button
              key={op.id}
              type="button"
              onClick={() => {
                setSelectedUser(op.username);
                setError(null);
              }}
              className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left transition-colors ${
                selectedUser === op.username
                  ? 'border-sky-500/60 bg-sky-500/15'
                  : 'border-[#1e2633] bg-[#080b10] hover:border-slate-600'
              }`}
            >
              <span className="text-xs font-semibold text-slate-100">{op.displayName}</span>
              <span className="font-mono text-[10px] uppercase text-sky-400">{op.role}</span>
            </button>
          ))}
        </div>

        {/* PIN Display */}
        <div className="mt-4 flex items-center justify-between rounded-lg border border-[#1e2633] bg-[#06080c] px-3 py-2.5">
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

        {/* Numeric Keypad for Touchscreens / Booth iPads */}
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
              className={`rounded-lg border py-2.5 transition-colors ${
                k === 'OK'
                  ? 'border-sky-500/50 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                  : 'border-[#1e2633] bg-[#080b10] text-slate-200 hover:bg-[#111620]'
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-3 rounded border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-center text-xs text-red-200">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
