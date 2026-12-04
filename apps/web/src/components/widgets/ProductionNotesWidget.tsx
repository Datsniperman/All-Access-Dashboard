import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Plus,
  Trash2,
} from 'lucide-react';
import type { ProductionNote, Room } from '@all-access/protocol';
import { apiJson } from '../../lib/api';

interface ProductionNotesWidgetProps {
  room?: Room;
  activeCueTitle: string | null;
  notes: ProductionNote[];
  canOperate: boolean;
  isAdmin: boolean;
  onAddNote: (input: {
    roomId: string;
    cueTitle?: string | null;
    category: ProductionNote['category'];
    severity: ProductionNote['severity'];
    text: string;
  }) => Promise<void>;
  onUpdateSeverity: (id: string, severity: ProductionNote['severity']) => Promise<void>;
}

export function ProductionNotesWidget({
  room,
  activeCueTitle,
  notes,
  canOperate,
  isAdmin,
  onAddNote,
  onUpdateSeverity,
}: ProductionNotesWidgetProps) {
  const [filter, setFilter] = useState<'all' | 'issue' | 'resolved'>('all');
  const [category, setCategory] = useState<ProductionNote['category']>('general');
  const [severity, setSeverity] = useState<ProductionNote['severity']>('info');
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const visible = notes.filter((n) => (filter === 'all' ? true : n.severity === filter));
  const openIssues = notes.filter((n) => n.severity === 'issue').length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canOperate || !room || !text.trim()) return;
    setSubmitting(true);
    try {
      await onAddNote({
        roomId: room.id,
        cueTitle: activeCueTitle,
        category,
        severity,
        text: text.trim(),
      });
      setText('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) return;
    await apiJson(`/api/notes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  };

  return (
    <div className="flex h-full flex-col gap-2.5">
      {/* Filter Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 text-[10px]">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-full px-2 py-0.5 font-medium ${
              filter === 'all'
                ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                : 'bg-white/[0.04] text-slate-400 hover:text-slate-200'
            }`}
          >
            All ({notes.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('issue')}
            className={`rounded-full px-2 py-0.5 font-medium ${
              filter === 'issue'
                ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/40'
                : 'bg-white/[0.04] text-slate-400 hover:text-slate-200'
            }`}
          >
            Open Issues ({openIssues})
          </button>
          <button
            type="button"
            onClick={() => setFilter('resolved')}
            className={`rounded-full px-2 py-0.5 font-medium ${
              filter === 'resolved'
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/40'
                : 'bg-white/[0.04] text-slate-400 hover:text-slate-200'
            }`}
          >
            Resolved
          </button>
        </div>

        {activeCueTitle && (
          <span className="truncate font-mono text-[10px] text-slate-500">
            Cue: {activeCueTitle}
          </span>
        )}
      </div>

      {/* Quick Log Input */}
      {canOperate && room && (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-wrap gap-1.5 text-xs">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ProductionNote['category'])}
            className="studio-input px-2 py-1 text-[11px]"
          >
            <option value="general">General</option>
            <option value="audio">Audio</option>
            <option value="video">Video / LED</option>
            <option value="rf">RF / IEM</option>
            <option value="network">Network / Dante</option>
          </select>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as ProductionNote['severity'])}
            className="studio-input px-2 py-1 text-[11px]"
          >
            <option value="info">Note</option>
            <option value="issue">Issue / Incident</option>
          </select>
          <input
            type="text"
            placeholder="Log handover note or live tech issue..."
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="studio-input min-w-0 flex-1 px-2.5 py-1 text-xs"
          />
          <button
            type="submit"
            disabled={submitting || !text.trim()}
            className="flex items-center gap-1 rounded-lg bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-200 ring-1 ring-sky-500/40 hover:bg-sky-500/30 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" /> Log
          </button>
        </form>
      )}

      {/* Timeline */}
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-auto pr-0.5">
        {visible.length === 0 ? (
          <div className="flex h-24 items-center justify-center text-xs text-slate-500">
            No production notes recorded yet.
          </div>
        ) : (
          visible.map((note) => {
            const isIssue = note.severity === 'issue';
            const isResolved = note.severity === 'resolved';
            return (
              <div
                key={note.id}
                className={`group rounded-lg border px-2.5 py-2 text-xs transition-colors ${
                  isIssue
                    ? 'border-amber-500/40 bg-amber-950/20'
                    : isResolved
                      ? 'border-emerald-500/25 bg-emerald-950/15'
                      : 'border-white/[0.06] bg-white/[0.02]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    {isIssue ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : isResolved ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    ) : (
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                    )}
                    <div className="min-w-0">
                      <p className="text-slate-100">{note.text}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-500">
                        <span className="uppercase text-sky-300">{note.category}</span>
                        <span>· {note.author}</span>
                        {note.cueTitle && <span>· Cue: {note.cueTitle}</span>}
                        <span>· {new Date(note.createdAt).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {canOperate && isIssue && (
                      <button
                        type="button"
                        onClick={() => void onUpdateSeverity(note.id, 'resolved')}
                        className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        Resolve
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(note.id)}
                        className="rounded p-1 text-slate-500 opacity-60 hover:bg-red-500/15 hover:text-red-300 group-hover:opacity-100"
                        title="Delete note (Admin)"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
