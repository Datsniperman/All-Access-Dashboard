import { useState } from 'react';
import { Megaphone, Trash2, X } from 'lucide-react';
import type { Room, StageMessage } from '@all-access/protocol';

interface StageMessageModalProps {
  rooms: Room[];
  selectedRoomId: string;
  currentMessages: Record<string, StageMessage | null>;
  senderName: string;
  onSend: (
    roomId: string,
    text: string,
    level: 'info' | 'warn' | 'urgent',
    flash: boolean,
    sentBy: string,
  ) => void;
  onClear: (roomId: string) => void;
  onClose: () => void;
}

const QUICK_MESSAGES = [
  'Wrap up in 1:00',
  'Handheld 2 battery low — swap after song',
  'Pastor mic live in 15 seconds',
  'Hold for stage reset',
];

export function StageMessageModal({
  rooms,
  selectedRoomId,
  currentMessages,
  senderName,
  onSend,
  onClear,
  onClose,
}: StageMessageModalProps) {
  const [targetRoom, setTargetRoom] = useState<string>(selectedRoomId);
  const [text, setText] = useState(currentMessages[selectedRoomId]?.text ?? '');
  const [level, setLevel] = useState<'info' | 'warn' | 'urgent'>('warn');
  const [flash, setFlash] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (targetRoom === '__all__') {
      for (const r of rooms) onSend(r.id, text.trim(), level, flash, senderName);
    } else {
      onSend(targetRoom, text.trim(), level, flash, senderName);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-xl border border-[#1e2633] bg-[#0b0e14] p-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#18202c] pb-2.5">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Send Stage / Confidence Alert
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

        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 font-mono text-[10px] text-slate-400">
              TARGET ROOM
              <select
                value={targetRoom}
                onChange={(e) => setTargetRoom(e.target.value)}
                className="rounded border border-[#1e2633] bg-[#080b10] px-2 py-1.5 text-xs text-slate-100"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
                <option value="__all__">ALL ROOMS / CAMPUSES</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 font-mono text-[10px] text-slate-400">
              ALERT LEVEL
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as 'info' | 'warn' | 'urgent')}
                className="rounded border border-[#1e2633] bg-[#080b10] px-2 py-1.5 text-xs text-slate-100"
              >
                <option value="info">Info (Blue)</option>
                <option value="warn">Warning (Amber)</option>
                <option value="urgent">Urgent (Red)</option>
              </select>
            </label>
          </div>

          <input
            type="text"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Message shown on Stage Display & Show Timer..."
            className="w-full rounded border border-[#1e2633] bg-[#080b10] px-3 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
          />

          <div className="flex flex-wrap gap-1.5">
            {QUICK_MESSAGES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setText(q)}
                className="rounded border border-[#1e2633] bg-[#080b10] px-2 py-1 text-[11px] text-slate-300 hover:border-sky-500/40"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={flash}
                onChange={(e) => setFlash(e.target.checked)}
                className="accent-amber-400"
              />
              Flash on Stage Monitor
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (targetRoom === '__all__') {
                    for (const r of rooms) onClear(r.id);
                  } else {
                    onClear(targetRoom);
                  }
                  onClose();
                }}
                className="flex items-center gap-1 rounded border border-[#232d3d] bg-[#111620] px-3 py-1.5 text-xs text-slate-300 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear
              </button>
              <button
                type="submit"
                className="rounded border border-amber-500/50 bg-amber-500/20 px-4 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
              >
                Send to Stage
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
