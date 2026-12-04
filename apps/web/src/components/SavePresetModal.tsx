import { useState } from 'react';
import { Save, X } from 'lucide-react';

interface SavePresetModalProps {
  defaultName: string;
  onConfirm: (name: string) => Promise<void>;
  onClose: () => void;
}

export function SavePresetModal({ defaultName, onConfirm, onClose }: SavePresetModalProps) {
  const [name, setName] = useState(defaultName);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onConfirm(name.trim());
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-[#1e2633] bg-[#0b0e14] p-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#18202c] pb-2.5">
          <div className="flex items-center gap-2">
            <Save className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Save Dashboard Preset
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-[#232d3d] p-1 text-slate-400 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-3 space-y-3">
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Preset Name (e.g., Sunday FOH Mix)"
            className="w-full rounded border border-[#1e2633] bg-[#080b10] px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#232d3d] px-3 py-1.5 text-xs text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded border border-sky-500/40 bg-sky-500/20 px-4 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30"
            >
              {saving ? 'Saving...' : 'Save Preset'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
