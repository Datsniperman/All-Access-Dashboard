import type { BroadcastMetricsState } from '@all-access/protocol';

interface BroadcastMetricsWidgetProps {
  metrics: BroadcastMetricsState;
}

export function BroadcastMetricsWidget({ metrics }: BroadcastMetricsWidgetProps) {
  const totalViewers =
    metrics.youtube.concurrentViewers + metrics.facebook.concurrentViewers;

  return (
    <div className="flex h-full flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between rounded border border-sky-500/30 bg-sky-500/10 px-3 py-2">
        <div>
          <div className="font-mono text-[10px] uppercase text-sky-300">
            Total Concurrent Live Viewers
          </div>
          <div className="text-xs text-slate-400">YouTube + Facebook Combined</div>
        </div>
        <div className="font-mono text-3xl font-bold tabular-nums text-sky-200">
          {totalViewers.toLocaleString()}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded border border-[#18202c] bg-[#080b10] p-2.5">
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className="font-bold text-red-400">YOUTUBE</span>
            <span className="text-emerald-400">{metrics.youtube.status.toUpperCase()}</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
            {metrics.youtube.concurrentViewers.toLocaleString()}
          </div>
          <div className="mt-0.5 truncate text-[10px] text-slate-500">
            Health: {metrics.youtube.health}
          </div>
        </div>

        <div className="rounded border border-[#18202c] bg-[#080b10] p-2.5">
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className="font-bold text-blue-400">FACEBOOK</span>
            <span className="text-emerald-400">{metrics.facebook.status.toUpperCase()}</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
            {metrics.facebook.concurrentViewers.toLocaleString()}
          </div>
          <div className="mt-0.5 truncate text-[10px] text-slate-500">
            {metrics.facebook.title}
          </div>
        </div>

        <div className="rounded border border-[#18202c] bg-[#080b10] p-2.5">
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className="font-bold text-emerald-400">RESI</span>
            <span className="text-emerald-400">
              {metrics.resi.encoderStatus.toUpperCase()}
            </span>
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-100">
            {(metrics.resi.bitrateKbps / 1000).toFixed(1)}M
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-slate-500">
            Sync {metrics.resi.avSyncMs}ms · Buf {metrics.resi.bufferHealthPct}%
          </div>
        </div>
      </div>
    </div>
  );
}
