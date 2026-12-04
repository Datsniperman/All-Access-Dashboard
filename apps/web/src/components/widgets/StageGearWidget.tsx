import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { RfChannelTelemetry, StageGearAssignment } from '@all-access/protocol';
import { apiFetch } from '../../lib/api';

interface StageGearWidgetProps {
  roomId?: string;
  assignments: StageGearAssignment[];
  rfChannels: RfChannelTelemetry[];
  canOperate?: boolean;
}

export function StageGearWidget({
  roomId,
  assignments,
  rfChannels,
  canOperate = true,
}: StageGearWidgetProps) {
  const rfById = new Map(rfChannels.map((c) => [c.id, c]));
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [role, setRole] = useState('Vocalist');
  const [micChannel, setMicChannel] = useState('WL-1');
  const [rfChannelId, setRfChannelId] = useState('');
  const [bodypackId, setBodypackId] = useState('');
  const [iemMix, setIemMix] = useState('Mix 1');
  const [stageInput, setStageInput] = useState('Dante 1');

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberName.trim()) return;
    setSaving(true);
    try {
      const payload: StageGearAssignment = {
        id: `gear-${Date.now().toString(36)}`,
        roomId: roomId ?? assignments[0]?.roomId ?? 'room-main',
        memberName: memberName.trim(),
        role: role.trim() || 'Team',
        micChannel: micChannel.trim() || 'Mic',
        rfChannelId: rfChannelId || null,
        bodypackId: bodypackId.trim() || null,
        iemMix: iemMix.trim() || 'Open',
        stageInput: stageInput.trim() || 'Stage',
      };
      const res = await apiFetch('/api/stage-gear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setMemberName('');
        setBodypackId('');
        setAdding(false);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center justify-between border-b border-[#161e2b] pb-1.5 text-[11px]">
        <span className="font-mono text-[10px] uppercase text-slate-400">
          {assignments.length} Assigned · {rfChannels.length} RF Linked
        </span>
        {canOperate && (
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/25"
          >
            {adding ? (
              <>
                <X className="h-3 w-3" /> Cancel
              </>
            ) : (
              <>
                <Plus className="h-3 w-3" /> Assign Gear
              </>
            )}
          </button>
        )}
      </div>

      {adding && (
        <form
          onSubmit={(e) => void handleAssign(e)}
          className="grid grid-cols-2 gap-1.5 rounded border border-[#1e2633] bg-[#080b10] p-2 text-[11px] sm:grid-cols-3"
        >
          <input
            type="text"
            required
            placeholder="Name (e.g. Sarah K.)"
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100"
          />
          <input
            type="text"
            placeholder="Role (Lead Vocal)"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100"
          />
          <input
            type="text"
            placeholder="Mic / Ch (HH-1)"
            value={micChannel}
            onChange={(e) => setMicChannel(e.target.value)}
            className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100"
          />
          <select
            value={rfChannelId}
            onChange={(e) => setRfChannelId(e.target.value)}
            className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-200"
          >
            <option value="">No RF Pack Linked</option>
            {rfChannels.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.channelName} ({ch.frequencyMhz} MHz)
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Pack ID (BP-03)"
            value={bodypackId}
            onChange={(e) => setBodypackId(e.target.value)}
            className="rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100"
          />
          <div className="flex gap-1">
            <input
              type="text"
              placeholder="IEM Mix"
              value={iemMix}
              onChange={(e) => setIemMix(e.target.value)}
              className="min-w-0 flex-1 rounded border border-[#263142] bg-[#0e131b] px-2 py-1 text-slate-100"
            />
            <button
              type="submit"
              disabled={saving}
              className="rounded bg-emerald-500/20 px-2.5 py-1 font-semibold text-emerald-200 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30 disabled:opacity-50"
            >
              Save
            </button>
          </div>
        </form>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#18202c] font-mono text-[10px] uppercase text-slate-500">
              <th className="py-1.5 pr-2">Member / Role</th>
              <th className="py-1.5 pr-2">Mic / RF</th>
              <th className="py-1.5 pr-2">Pack</th>
              <th className="py-1.5 pr-2">IEM Mix</th>
              <th className="py-1.5 text-right">Batt</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#141b25]">
            {assignments.map((row) => {
              const rf = row.rfChannelId ? rfById.get(row.rfChannelId) : undefined;
              const low = rf ? rf.batteryBars <= 2 : false;
              return (
                <tr key={row.id} className="hover:bg-[#0d121a]">
                  <td className="py-2 pr-2">
                    <div className="font-semibold text-slate-100">{row.memberName}</div>
                    <div className="text-[10px] text-slate-400">{row.role}</div>
                  </td>
                  <td className="py-2 pr-2">
                    <div className="text-slate-200">{row.micChannel}</div>
                    <div className="font-mono text-[10px] text-slate-500">{row.stageInput}</div>
                  </td>
                  <td className="py-2 pr-2 font-mono text-[11px] text-sky-300">
                    {row.bodypackId ?? '--'}
                  </td>
                  <td className="py-2 pr-2 text-slate-300">{row.iemMix}</td>
                  <td
                    className={`py-2 text-right font-mono text-[11px] font-semibold ${
                      low ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {rf ? `${rf.batteryBars}/5` : '--'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
