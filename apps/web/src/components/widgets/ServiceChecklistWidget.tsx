import { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type { ChecklistDepartment, ChecklistItem, Room } from '@all-access/protocol';
import { apiJson } from '../../lib/api';

interface ServiceChecklistWidgetProps {
  room?: Room;
  items: ChecklistItem[];
  canOperate: boolean;
  isAdmin: boolean;
  onToggle: (roomId: string, itemId: string, completed: boolean) => Promise<void>;
  onReset: (roomId: string) => Promise<void>;
}

const DEPT_META: Record<ChecklistDepartment, { label: string; badge: string }> = {
  audio: { label: 'Audio', badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30' },
  video: { label: 'Video', badge: 'bg-purple-500/15 text-purple-300 border-purple-500/30' },
  broadcast: { label: 'Broadcast', badge: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  lighting: { label: 'Lighting', badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  stage: { label: 'Stage', badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
};

export function ServiceChecklistWidget({
  room,
  items,
  canOperate,
  isAdmin,
  onToggle,
  onReset,
}: ServiceChecklistWidgetProps) {
  const [filterDept, setFilterDept] = useState<ChecklistDepartment | 'all'>('all');
  const [adding, setAdding] = useState(false);
  const [newDept, setNewDept] = useState<ChecklistDepartment>('audio');
  const [newLabel, setNewLabel] = useState('');
  const [saving, setSaving] = useState(false);

  if (!room) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-slate-500">
        Select a room to view readiness checklist
      </div>
    );
  }

  const doneCount = items.filter((i) => i.completed).length;
  const totalCount = items.length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const visible = filterDept === 'all' ? items : items.filter((i) => i.department === filterDept);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newLabel.trim()) return;
    setSaving(true);
    try {
      await apiJson(`/api/rooms/${encodeURIComponent(room.id)}/checklist/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ department: newDept, label: newLabel.trim() }),
      });
      setNewLabel('');
      setAdding(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (itemId: string) => {
    if (!isAdmin) return;
    await apiJson(
      `/api/rooms/${encodeURIComponent(room.id)}/checklist/items/${encodeURIComponent(itemId)}`,
      { method: 'DELETE' },
    );
  };

  return (
    <div className="flex h-full flex-col gap-2.5">
      {/* Progress Summary */}
      <div className="studio-inset rounded-lg p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-slate-100">
                {doneCount} / {totalCount} VERIFIED
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                  pct === 100
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : pct >= 50
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {pct === 100 ? 'SHOW READY' : `${pct}%`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {canOperate && (
              <button
                type="button"
                onClick={() => void onReset(room.id)}
                className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-slate-300 hover:bg-white/[0.08]"
                title="Reset all checks for next service"
              >
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
            )}
            {isAdmin ? (
              <button
                type="button"
                onClick={() => setAdding((v) => !v)}
                className="flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/15 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25"
              >
                {adding ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                {adding ? 'Close' : 'Add Check'}
              </button>
            ) : (
              <span
                className="flex items-center gap-1 rounded-md border border-white/5 px-2 py-1 text-[10px] text-slate-500"
                title="Admin account required to add or remove checklist items"
              >
                <Lock className="h-3 w-3" /> Admin
              </span>
            )}
          </div>
        </div>

        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className={`h-full transition-all duration-300 ${
              pct === 100 ? 'bg-emerald-400' : 'bg-gradient-to-r from-sky-500 to-cyan-400'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Department Filter Pills */}
      <div className="flex flex-wrap gap-1 text-[10px]">
        <button
          type="button"
          onClick={() => setFilterDept('all')}
          className={`rounded-full px-2 py-0.5 font-medium transition-colors ${
            filterDept === 'all'
              ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
              : 'bg-white/[0.04] text-slate-400 hover:text-slate-200'
          }`}
        >
          All ({items.length})
        </button>
        {(Object.keys(DEPT_META) as ChecklistDepartment[]).map((dept) => (
          <button
            key={dept}
            type="button"
            onClick={() => setFilterDept(dept)}
            className={`rounded-full px-2 py-0.5 font-medium transition-colors ${
              filterDept === dept
                ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                : 'bg-white/[0.04] text-slate-400 hover:text-slate-200'
            }`}
          >
            {DEPT_META[dept].label}
          </button>
        ))}
      </div>

      {adding && isAdmin && (
        <form
          onSubmit={(e) => void handleAdd(e)}
          className="studio-inset flex flex-wrap gap-1.5 rounded-lg p-2 text-xs"
        >
          <select
            value={newDept}
            onChange={(e) => setNewDept(e.target.value as ChecklistDepartment)}
            className="studio-input px-2 py-1 text-[11px]"
          >
            {(Object.keys(DEPT_META) as ChecklistDepartment[]).map((d) => (
              <option key={d} value={d}>
                {DEPT_META[d].label}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            placeholder="Checklist step (e.g. Confirm livestream backup key)"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            className="studio-input min-w-0 flex-1 px-2.5 py-1 text-xs"
          />
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30 disabled:opacity-50"
          >
            Save
          </button>
        </form>
      )}

      {/* Checklist Items */}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-auto pr-0.5">
        {visible.map((item) => {
          const meta = DEPT_META[item.department] ?? DEPT_META.stage;
          return (
            <div
              key={item.id}
              className={`group flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                item.completed
                  ? 'border-emerald-500/25 bg-emerald-950/15'
                  : 'border-white/[0.06] bg-white/[0.02] hover:border-white/15'
              }`}
            >
              <button
                type="button"
                disabled={!canOperate}
                onClick={() => void onToggle(room.id, item.id, !item.completed)}
                className="flex min-w-0 flex-1 items-start gap-2.5 text-left disabled:cursor-default"
              >
                {item.completed ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 group-hover:text-sky-400" />
                )}
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-xs font-medium ${
                      item.completed ? 'text-slate-400 line-through' : 'text-slate-100'
                    }`}
                  >
                    {item.label}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className={`rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase ${meta.badge}`}>
                      {meta.label}
                    </span>
                    {item.completedBy && (
                      <span className="font-mono text-[10px] text-emerald-400/80">
                        Verified by {item.completedBy}
                      </span>
                    )}
                  </div>
                </div>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  className="rounded p-1 text-slate-500 opacity-60 hover:bg-red-500/15 hover:text-red-300 group-hover:opacity-100"
                  title="Remove check item (Admin)"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
