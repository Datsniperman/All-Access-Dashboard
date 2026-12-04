import { useState } from 'react';
import { Pin, Radar, Video } from 'lucide-react';
import type { NdiDiscoveredSource, VideoFeedState } from '@all-access/protocol';

interface VideoMonitorWidgetProps {
  feeds: VideoFeedState[];
  ndiSources: NdiDiscoveredSource[];
}

export function VideoMonitorWidget({ feeds, ndiSources }: VideoMonitorWidgetProps) {
  const [scanning, setScanning] = useState(false);

  const handleScanNdi = async () => {
    setScanning(true);
    try {
      await fetch('/api/ndi/scan', { method: 'POST' });
    } finally {
      setTimeout(() => setScanning(false), 600);
    }
  };

  const handlePinSource = async (src: NdiDiscoveredSource) => {
    await fetch('/api/ndi/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(src),
    });
  };

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Live Network NDI Auto-Discovery Bar */}
      <div className="rounded border border-[#18202c] bg-[#080b10] p-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-sky-300">
            <Radar className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            LAN NDI Auto-Detect ({ndiSources.length} found via mDNS)
          </div>
          <button
            type="button"
            onClick={() => void handleScanNdi()}
            className="rounded border border-sky-500/30 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] text-sky-200 hover:bg-sky-500/25"
          >
            {scanning ? 'Scanning...' : 'Scan NDI'}
          </button>
        </div>

        {ndiSources.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ndiSources.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => void handlePinSource(src)}
                className="flex items-center gap-1.5 rounded border border-[#1e2633] bg-[#0b0e14] px-2 py-1 text-[11px] text-slate-200 hover:border-sky-500/50"
                title={`IP ${src.ip}:${src.port} (${src.groups}) — Click to pin`}
              >
                <Pin className="h-3 w-3 text-sky-400" />
                <span>{src.name}</span>
                <span className="font-mono text-[9px] text-slate-500">{src.ip}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-1.5 text-[11px] text-slate-500">
            Listening for <code className="text-slate-400">_ndi._tcp.local</code> on LAN. Start an NDI sender (ProPresenter, OBS NDI, vMix, NDI Tools) and click Scan NDI.
          </div>
        )}
      </div>

      {/* Pinned Video Feeds */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {feeds.map((feed) => (
          <div
            key={feed.id}
            className="flex flex-col justify-between overflow-hidden rounded-md border border-[#18202c] bg-[#06080c]"
          >
            <div className="relative flex h-24 flex-col items-center justify-center bg-gradient-to-br from-[#0b1220] to-[#050608] p-2">
              <Video className="h-6 w-6 text-sky-400/70" />
              <span className="mt-1 max-w-full truncate font-mono text-[10px] text-slate-400">
                {feed.url}
              </span>
              <span
                className={`absolute left-2 top-2 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                  feed.status === 'online'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}
              >
                {feed.sourceType} · {feed.status}
              </span>
            </div>
            <div className="flex items-center justify-between border-t border-[#161e2b] px-2.5 py-1.5 text-[11px]">
              <span className="truncate font-semibold text-slate-200">{feed.label}</span>
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                {(feed.bitrateKbps / 1000).toFixed(1)} Mbps · {feed.avSyncMs}ms
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
