import { useState } from 'react';
import { Pin, Radar, Trash2, Video } from 'lucide-react';
import type { NdiDiscoveredSource, VideoFeedState } from '@all-access/protocol';

interface VideoMonitorWidgetProps {
  feeds: VideoFeedState[];
  ndiSources: NdiDiscoveredSource[];
}

function getNdiStreamUrl(feed: VideoFeedState): string | null {
  if (feed.sourceType !== 'ndi' || !feed.url.startsWith('ndi://')) return null;
  // Skip the seeded placeholder feed that has no real IP
  if (feed.url.includes('FOH-SWITCHER')) return null;
  const withoutProto = feed.url.slice('ndi://'.length);
  const slashIdx = withoutProto.indexOf('/');
  if (slashIdx < 0) {
    return `/api/ndi/stream?name=${encodeURIComponent(feed.label)}`;
  }
  const hostPort = withoutProto.slice(0, slashIdx);
  const name = decodeURIComponent(withoutProto.slice(slashIdx + 1));
  return `/api/ndi/stream?name=${encodeURIComponent(name)}&url=${encodeURIComponent(hostPort)}`;
}

export function VideoMonitorWidget({ feeds, ndiSources }: VideoMonitorWidgetProps) {
  const [scanning, setScanning] = useState(false);
  const [failedStreams, setFailedStreams] = useState<Record<string, boolean>>({});

  const handleScanNdi = async () => {
    setScanning(true);
    try {
      await fetch('/api/ndi/scan', { method: 'POST' });
    } finally {
      setTimeout(() => setScanning(false), 700);
    }
  };

  const handlePinSource = async (src: NdiDiscoveredSource) => {
    setFailedStreams((prev) => ({ ...prev, [src.id]: false }));
    await fetch('/api/ndi/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(src),
    });
  };

  const handleRemoveFeed = async (feedId: string) => {
    await fetch(`/api/video/feeds/${encodeURIComponent(feedId)}`, { method: 'DELETE' });
  };

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Live Network NDI Auto-Discovery Bar */}
      <div className="rounded border border-[#18202c] bg-[#080b10] p-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-sky-300">
            <Radar className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            LAN NDI Auto-Detect ({ndiSources.length} found)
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
                title={`IP ${src.ip}:${src.port} (${src.groups}) — Click to pin live stream`}
              >
                <Pin className="h-3 w-3 text-sky-400" />
                <span>{src.name}</span>
                <span className="font-mono text-[9px] text-slate-500">{src.ip}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-1.5 text-[11px] text-slate-500">
            Listening for <code className="text-slate-400">_ndi._tcp.local</code> and NDI Runtime sources. Start an NDI sender and click Scan NDI.
          </div>
        )}
      </div>

      {/* Video Feeds Grid */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {feeds.map((feed) => {
          const streamUrl = getNdiStreamUrl(feed);
          const hasFailed = Boolean(failedStreams[feed.id]);

          return (
            <div
              key={feed.id}
              className="group flex flex-col justify-between overflow-hidden rounded-md border border-[#18202c] bg-[#06080c]"
            >
              <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#0b1220] to-[#050608]">
                {streamUrl && !hasFailed ? (
                  <img
                    src={streamUrl}
                    alt={feed.label}
                    onError={() =>
                      setFailedStreams((prev) => ({ ...prev, [feed.id]: true }))
                    }
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-2 text-center">
                    <Video className="h-6 w-6 text-sky-400/70" />
                    <span className="mt-1 max-w-full truncate font-mono text-[10px] text-slate-400">
                      {feed.url}
                    </span>
                    {streamUrl && hasFailed && (
                      <button
                        type="button"
                        onClick={() =>
                          setFailedStreams((prev) => ({ ...prev, [feed.id]: false }))
                        }
                        className="mt-1.5 rounded border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] text-sky-200"
                      >
                        Reconnect NDI
                      </button>
                    )}
                  </div>
                )}

                <span
                  className={`absolute left-2 top-2 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                    streamUrl && !hasFailed
                      ? 'bg-red-500/80 text-white'
                      : feed.status === 'online'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {streamUrl && !hasFailed ? 'NDI · LIVE' : `${feed.sourceType} · ${feed.status}`}
                </span>

                <button
                  type="button"
                  onClick={() => void handleRemoveFeed(feed.id)}
                  className="absolute right-2 top-2 rounded bg-black/60 p-1 text-slate-400 opacity-0 transition-opacity hover:text-red-400 group-hover:opacity-100"
                  title="Remove feed"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>

              <div className="flex items-center justify-between border-t border-[#161e2b] px-2.5 py-1.5 text-[11px]">
                <span className="truncate font-semibold text-slate-200">{feed.label}</span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400">
                  {(feed.bitrateKbps / 1000).toFixed(1)} Mbps · {feed.avSyncMs}ms
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
