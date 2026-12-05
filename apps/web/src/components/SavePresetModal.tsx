import { useState } from 'react';
import { Bookmark, Globe, Save, Star, X } from 'lucide-react';

interface SavePresetModalProps {
  defaultName: string;
  isAdmin: boolean;
  onConfirm: (input: { name: string; personal: boolean; setAsDefault: boolean }) => Promise<void>;
  onClose: () => void;
}

export function SavePresetModal({
  defaultName,
  isAdmin,
  onConfirm,
  onClose,
}: SavePresetModalProps) {
  const [name, setName] = useState(defaultName);
  const [personal, setPersonal] = useState(!isAdmin);
  const [setAsDefault, setSetAsDefault] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onConfirm({ name: name.trim(), personal: isAdmin ? personal : true, setAsDefault });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="studio-card glass-modal-enter w-full max-w-md rounded-[28px] p-5">
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2">
            <Save className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Save Dashboard Layout
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5 text-xs">
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Dashboard Name (e.g., Sunday Fold View)"
            className="studio-input min-h-[44px] w-full px-3 py-2 text-sm"
          />

          {isAdmin && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPersonal(true)}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3 font-medium ${
                  personal
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                    : 'border-white/10 bg-white/[0.03] text-slate-400'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                My Account
              </button>
              <button
                type="button"
                onClick={() => setPersonal(false)}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border px-3 font-medium ${
                  !personal
                    ? 'border-amber-400/60 bg-amber-500/20 text-amber-100'
                    : 'border-white/10 bg-white/[0.03] text-slate-400'
                }`}
              >
                <Globe className="h-3.5 w-3.5" />
                Shared Team
              </button>
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-slate-200">
            <input
              type="checkbox"
              checked={setAsDefault}
              onChange={(e) => setSetAsDefault(e.target.checked)}
              className="accent-sky-400"
            />
            <Star className="h-3.5 w-3.5 text-amber-300" />
            <span>Set as my default dashboard on login</span>
          </label>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-white/10 bg-white/[0.04] px-4 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-xl border border-sky-500/40 bg-sky-500/25 px-4 text-xs font-semibold text-sky-100 hover:bg-sky-500/35"
            >
              {saving ? 'Saving...' : 'Save Dashboard'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
