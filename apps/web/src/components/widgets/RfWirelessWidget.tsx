import { Battery, BatteryWarning, VolumeX } from 'lucide-react';
import type { RfChannelTelemetry } from '@all-access/protocol';

interface RfWirelessWidgetProps {
  channels: RfChannelTelemetry[];
}

export function RfWirelessWidget({ channels }: RfWirelessWidgetProps) {
  return (
    <div className="flex flex-col gap-2">
      {channels.map((ch) => {
        const lowBatt = ch.batteryBars <= 2;
        const audioPct = Math.max(0, Math.min(100, ((ch.audioLevelDbfs + 60) / 60) * 100));

        return (
          <div
            key={ch.id}
            className={`rounded-md border px-2.5 py-2 ${
              lowBatt
                ? 'border-amber-500/50 bg-amber-500/10'
                : 'border-[#18202c] bg-[#080b10]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                    ch.vendor === 'shure'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-sky-500/20 text-sky-300'
                  }`}
                >
                  {ch.vendor}
                </span>
                <span className="truncate text-xs font-semibold text-slate-100">
                  {ch.channelName}
                </span>
                {ch.muted && <VolumeX className="h-3.5 w-3.5 text-red-400" />}
              </div>

              <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                <span className="text-slate-400">{ch.frequencyMhz} MHz</span>
                <span className="text-slate-300">{ch.rfSignalDbm} dBm</span>
                <span
                  className={`flex items-center gap-1 font-semibold ${
                    lowBatt ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {lowBatt ? (
                    <BatteryWarning className="h-3.5 w-3.5" />
                  ) : (
                    <Battery className="h-3.5 w-3.5" />
                  )}
                  {ch.batteryBars}/5 ({Math.floor(ch.batteryMinutes / 60)}h{ch.batteryMinutes % 60}m)
                </span>
              </div>
            </div>

            <div className="mt-1.5 flex items-center gap-2">
              <span className="font-mono text-[9px] text-slate-500">{ch.model}</span>
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#151c27]">
                <div
                  className="h-full bg-sky-400 transition-all duration-150"
                  style={{ width: `${audioPct}%` }}
                />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
