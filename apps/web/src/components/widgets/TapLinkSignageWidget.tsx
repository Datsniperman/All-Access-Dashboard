import { useState } from 'react';
import { Baby, ExternalLink, Nfc, Plus, Save, Trash2, X } from 'lucide-react';
import type { ChildCallAlert, ServiceTimingEntry, TapLinkRule, TapLinkState } from '@all-access/protocol';
import { apiUrl } from '../../lib/api';

interface TapLinkSignageWidgetProps {
  roomId: string;
  tapLink: TapLinkState;
  childCall: ChildCallAlert | null;
  timingHistory: ServiceTimingEntry[];
  isAdmin: boolean;
  canOperateShow: boolean;
  onSetChildCall: (roomId: string, code: string, note: string) => void;
  onClearChildCall: (roomId: string) => void;
  onSaveTapLink: (defaultUrl: string, rules: TapLinkRule[]) => Promise<void>;
}

export function TapLinkSignageWidget({
  roomId,
  tapLink,
  childCall,
  timingHistory,
  isAdmin,
  canOperateShow,
  onSetChildCall,
  onClearChildCall,
  onSaveTapLink,
}: TapLinkSignageWidgetProps) {
  const [callCode, setCallCode] = useState(childCall?.code ?? '');
  const [callNote, setCallNote] = useState(childCall?.note ?? '');
  const [editingRules, setEditingRules] = useState(false);
  const [defaultUrl, setDefaultUrl] = useState(tapLink.defaultUrl);
  const [rules, setRules] = useState<TapLinkRule[]>(tapLink.rules);
  const [saving, setSaving] = useState(false);

  const tapEndpoint = apiUrl('/go');

  const handleTriggerCall = (e: React.FormEvent) => {
    e.preventDefault();
    if (!callCode.trim()) return;
    onSetChildCall(roomId, callCode.trim(), callNote.trim());
    setCallCode('');
    setCallNote('');
  };

  const handleSaveRules = async () => {
    setSaving(true);
    try {
      await onSaveTapLink(defaultUrl, rules);
      setEditingRules(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 text-xs">
      {/* Live NFC TapLink Hub */}
      <div className="studio-inset rounded-2xl p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Nfc className="h-4 w-4 text-cyan-400" />
            <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
              TapLink Live NFC URL
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-slate-300">
              {tapLink.tapCount} taps
            </span>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setDefaultUrl(tapLink.defaultUrl);
                  setRules(tapLink.rules);
                  setEditingRules((v) => !v);
                }}
                className="rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-semibold text-slate-200"
              >
                {editingRules ? 'Done' : 'Edit Rules'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-2">
          <div className="min-w-0">
            <div className="font-semibold text-cyan-100">{tapLink.activeLabel}</div>
            <div className="truncate font-mono text-[10px] text-cyan-300">{tapLink.activeUrl}</div>
          </div>
          <a
            href={tapEndpoint}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-2.5 py-1 font-mono text-[10px] font-bold text-cyan-100"
          >
            Test /go <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        {editingRules && isAdmin && (
          <div className="mt-2.5 space-y-2 border-t border-white/10 pt-2.5">
            <input
              type="url"
              value={defaultUrl}
              onChange={(e) => setDefaultUrl(e.target.value)}
              placeholder="Fallback URL"
              className="studio-input w-full px-2.5 py-1.5 font-mono text-[11px]"
            />
            {rules.map((r, idx) => (
              <div key={r.id} className="grid grid-cols-1 gap-1.5 sm:grid-cols-7">
                <input
                  type="text"
                  value={r.cueMatch}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, cueMatch: e.target.value } : x)),
                    )
                  }
                  placeholder="keywords (e.g. give|offer)"
                  className="studio-input px-2 py-1 font-mono text-[10px] sm:col-span-2"
                />
                <input
                  type="text"
                  value={r.label}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)),
                    )
                  }
                  placeholder="Label"
                  className="studio-input px-2 py-1 text-[11px] sm:col-span-2"
                />
                <input
                  type="url"
                  value={r.targetUrl}
                  onChange={(e) =>
                    setRules((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, targetUrl: e.target.value } : x)),
                    )
                  }
                  placeholder="https://..."
                  className="studio-input px-2 py-1 font-mono text-[10px] sm:col-span-2"
                />
                <button
                  type="button"
                  onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}
                  className="flex items-center justify-center rounded-lg border border-white/10 text-slate-400 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            <div className="flex justify-between">
              <button
                type="button"
                onClick={() =>
                  setRules((prev) => [
                    ...prev,
                    {
                      id: `tap-${Date.now()}`,
                      cueMatch: 'welcome',
                      label: 'New Action',
                      targetUrl: 'https://example.org',
                    },
                  ])
                }
                className="flex items-center gap-1 text-[11px] text-cyan-300"
              >
                <Plus className="h-3 w-3" /> Add Rule
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveRules()}
                className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-500/40"
              >
                <Save className="h-3 w-3" /> Save Rules
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Nursery / Child Call & Lobby Signage */}
      <div className="studio-inset rounded-2xl p-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-amber-300">
            <Baby className="h-3.5 w-3.5" />
            Child Call & Lobby Banner
          </span>
          {childCall && canOperateShow && (
            <button
              type="button"
              onClick={() => onClearChildCall(roomId)}
              className="flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-100"
            >
              <X className="h-3 w-3" /> Clear #{childCall.code}
            </button>
          )}
        </div>

        {childCall ? (
          <div className="mt-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-amber-100">
            <span className="font-mono text-sm font-black">PARENT #{childCall.code}</span>
            {childCall.note && <span className="ml-2 text-xs">{childCall.note}</span>}
          </div>
        ) : (
          canOperateShow && (
            <form onSubmit={handleTriggerCall} className="mt-2 flex gap-1.5">
              <input
                type="text"
                value={callCode}
                onChange={(e) => setCallCode(e.target.value)}
                placeholder="Code (B-104)"
                className="studio-input w-24 px-2.5 py-1.5 font-mono text-xs uppercase"
              />
              <input
                type="text"
                value={callNote}
                onChange={(e) => setCallNote(e.target.value)}
                placeholder="Room note (optional)"
                className="studio-input flex-1 px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-xl bg-amber-500/25 px-3 py-1.5 font-semibold text-amber-100 ring-1 ring-amber-400/45"
              >
                Post
              </button>
            </form>
          )
        )}
      </div>

      {/* Saved Service Planned vs Actual Timing Log */}
      {timingHistory.length > 0 && (
        <div className="space-y-1">
          <div className="font-mono text-[10px] font-bold uppercase text-slate-400">
            Recent Planned vs Actual Cue Timing
          </div>
          <div className="max-h-28 space-y-1 overflow-y-auto">
            {timingHistory.slice(0, 5).map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-black/30 px-2.5 py-1 font-mono text-[10px]"
              >
                <span className="truncate text-slate-200">{entry.title}</span>
                <span className={entry.varianceSec > 0 ? 'text-amber-300' : 'text-emerald-300'}>
                  {entry.varianceSec > 0 ? `+${entry.varianceSec}s` : `${entry.varianceSec}s`} (
                  {Math.round(entry.actualSec / 60)}m vs {Math.round(entry.plannedSec / 60)}m)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
