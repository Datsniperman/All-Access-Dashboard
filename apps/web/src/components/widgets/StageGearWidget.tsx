import type { RfChannelTelemetry, StageGearAssignment } from '@all-access/protocol';

interface StageGearWidgetProps {
  assignments: StageGearAssignment[];
  rfChannels: RfChannelTelemetry[];
}

export function StageGearWidget({ assignments, rfChannels }: StageGearWidgetProps) {
  const rfById = new Map(rfChannels.map((c) => [c.id, c]));

  return (
    <div className="overflow-x-auto">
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
  );
}
