import { useState } from 'react';
import { Bell, CheckCircle2, Send, Users, Wifi } from 'lucide-react';
import type { CrewPage, CrewPresenceMember, OperatorAccount } from '@all-access/protocol';

interface CrewPagingWidgetProps {
  operators: OperatorAccount[];
  pages: CrewPage[];
  presence: CrewPresenceMember[];
  currentOperator: OperatorAccount | null;
  canOperate?: boolean;
  onSendPage: (targetOperatorId: string | null, message: string, urgent: boolean) => void;
  onConfirmPage: (pageId: string) => void;
  onSetCheckIn: (checkedIn: boolean) => void;
}

export function CrewPagingWidget({
  operators,
  pages,
  presence,
  currentOperator,
  canOperate = true,
  onSendPage,
  onConfirmPage,
  onSetCheckIn,
}: CrewPagingWidgetProps) {
  const [targetId, setTargetId] = useState<string>('');
  const [message, setMessage] = useState('');
  const [urgent, setUrgent] = useState(false);

  const myPresence = presence.find((p) => p.operatorId === currentOperator?.id);
  const amCheckedIn = myPresence?.checkedIn ?? true;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    onSendPage(targetId || null, message.trim(), urgent);
    setMessage('');
  };

  return (
    <div className="flex h-full flex-col gap-3 text-xs">
      {/* Direct Crew Pager Composer */}
      {canOperate && (
        <form onSubmit={handleSubmit} className="studio-inset space-y-2 rounded-2xl p-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="studio-input min-h-[38px] px-2.5 text-xs font-semibold text-cyan-200"
            >
              <option value="">All Crew</option>
              {operators.map((op) => (
                <option key={op.id} value={op.id}>
                  Page: {op.displayName} (@{op.username})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setUrgent((u) => !u)}
              className={`min-h-[38px] rounded-xl border px-3 font-mono text-[10px] font-bold uppercase ${
                urgent
                  ? 'border-red-400/60 bg-red-500/25 text-red-100'
                  : 'border-white/10 bg-white/[0.04] text-slate-400'
              }`}
            >
              {urgent ? 'Buzz Urgent' : 'Normal Page'}
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Page message (e.g., Check wireless pack 2 battery)..."
              className="studio-input min-h-[42px] flex-1 px-3 text-xs"
            />
            <button
              type="submit"
              className="touch-chip flex min-h-[42px] items-center gap-1.5 rounded-xl bg-cyan-500/25 px-3.5 font-semibold text-cyan-100 ring-1 ring-cyan-400/50 hover:bg-cyan-500/35"
            >
              <Send className="h-3.5 w-3.5" />
              Page
            </button>
          </div>
        </form>
      )}

      {/* Checked-In Crew Pills */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-slate-400">
            <Users className="h-3.5 w-3.5 text-emerald-400" />
            On-Site & Connected ({presence.filter((p) => p.checkedIn).length})
          </span>
          {currentOperator && (
            <button
              type="button"
              onClick={() => onSetCheckIn(!amCheckedIn)}
              className={`flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                amCheckedIn
                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                  : 'border-white/10 bg-white/[0.04] text-slate-400'
              }`}
            >
              <Wifi className="h-3 w-3" />
              {amCheckedIn ? 'Checked In' : 'Check In'}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {presence.length === 0 ? (
            <span className="text-[11px] text-slate-500">No active signed-in stations yet.</span>
          ) : (
            presence.map((member, idx) => (
              <span
                key={`${member.username}-${idx}`}
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${
                  member.checkedIn
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                    : 'border-white/10 bg-white/[0.03] text-slate-400'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    member.checkedIn ? 'bg-emerald-400' : 'bg-slate-500'
                  }`}
                />
                <span className="font-semibold">{member.displayName}</span>
                <span className="font-mono text-[9px] text-slate-400">{member.deviceLabel}</span>
              </span>
            ))
          )}
        </div>
      </div>

      {/* Live Pages & Read Receipts */}
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
        {pages.length === 0 ? (
          <div className="studio-inset rounded-xl p-3 text-center text-[11px] text-slate-500">
            No crew pages sent this service.
          </div>
        ) : (
          pages.map((pg) => {
            const confirmed = pg.confirmedBy.length > 0;
            const myName = currentOperator?.displayName ?? '';
            const iConfirmed = myName && pg.confirmedBy.includes(myName);
            return (
              <div
                key={pg.id}
                className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2 ${
                  pg.urgent && !confirmed
                    ? 'border-red-500/55 bg-red-950/35'
                    : 'border-white/[0.08] bg-white/[0.02]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <Bell className={`h-3 w-3 ${pg.urgent ? 'text-red-400' : 'text-cyan-400'}`} />
                    <span className="font-bold text-slate-200">{pg.targetDisplayName}</span>
                    <span className="text-slate-500">from {pg.senderName}</span>
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-slate-100">{pg.message}</div>
                  {confirmed && (
                    <div className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Confirmed by {pg.confirmedBy.join(', ')}
                    </div>
                  )}
                </div>

                {!iConfirmed && (
                  <button
                    type="button"
                    onClick={() => onConfirmPage(pg.id)}
                    className="touch-chip min-h-[38px] shrink-0 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-3 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/30"
                  >
                    Confirm
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
