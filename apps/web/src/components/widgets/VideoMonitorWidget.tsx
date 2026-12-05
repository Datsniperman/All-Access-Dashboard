import { useState } from 'react';
import { Lock, Maximize2, Minimize2, Pin, Radar, Trash2, Video } from 'lucide-react';
import type { NdiDiscoveredSource, VideoFeedState } from '@all-access/protocol';
import { apiFetch, apiUrl } from '../../lib/api';

interface VideoMonitorWidgetProps {
  feeds: VideoFeedState[];
  ndiSources: NdiDiscoveredSource[];
  isAdmin?: boolean;
  canOperate?: boolean;
}

function getNdiStreamUrl(feed: VideoFeedState): string | null {
  if (feed.sourceType !== 'ndi' || !feed.url.startsWith('ndi://')) return null;
  if (feed.url.includes('FOH-SWITCHER')) return null;
  const withoutProto = feed.url.slice('ndi://'.length);
  const slashIdx = withoutProto.indexOf('/');
  if (slashIdx < 0) {
    return apiUrl(`/api/ndi/stream?name=${encodeURIComponent(feed.label)}`);
  }
  const hostPort = withoutProto.slice(0, slashIdx);
  const name = decodeURIComponent(withoutProto.slice(slashIdx + 1));
  return apiUrl(`/api/ndi/stream?name=${encodeURIComponent(name)}&url=${encodeURIComponent(hostPort)}`);
}

export function VideoMonitorWidget({
  feeds,
  ndiSources,
  isAdmin = false,
  canOperate = true,
}: VideoMonitorWidgetProps) {
  const [scanning, setScanning] = useState(false);
  const [focusedFeedId, setFocusedFeedId] = useState<string | null>(null);
  const [failedStreams, setFailedStreams] = useState<Record<string, boolean>>({});

  const handleScanNdi = async () => {
    if (!canOperate) return;
    setScanning(true);
    try {
      await apiFetch('/api/ndi/scan', { method: 'POST' });
    } finally {
      setTimeout(() => setScanning(false), 700);
    }
  };

  const handlePinSource = async (src: NdiDiscoveredSource) => {
    if (!isAdmin) return;
    setFailedStreams((prev) => ({ ...prev, [src.id]: false }));
    await apiFetch('/api/ndi/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(src),
    });
  };

  const handleRemoveFeed = async (feedId: string) => {
    if (!isAdmin) return;
    if (focusedFeedId === feedId) setFocusedFeedId(null);
    await apiFetch(`/api/video/feeds/${encodeURIComponent(feedId)}`, { method: 'DELETE' });
  };

  const focusedFeed = focusedFeedId ? feeds.find((f) => f.id === focusedFeedId) : null;

  // Full-widget expanded view when a user clicks an NDI/video feed
  if (focusedFeed) {
    const streamUrl = getNdiStreamUrl(focusedFeed);
    const hasFailed = Boolean(failedStreams[focusedFeed.id]);

    return (
      <div className="relative flex h-full w-full flex-col overflow-hidden rounded-md border border-[#1e2633] bg-[#050608]">
        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black">
          {streamUrl && !hasFailed ? (
            <img
              src={streamUrl}
              alt={focusedFeed.label}
              onError={() =>
                setFailedStreams((prev) => ({ ...prev, [focusedFeed.id]: true }))
              }
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center justify-center p-4 text-center">
              <Video className="h-10 w-10 text-sky-400/70" />
              <div className="mt-2 font-mono text-xs text-slate-300">{focusedFeed.label}</div>
              <div className="mt-1 font-mono text-[11px] text-slate-500">{focusedFeed.url}</div>
              {streamUrl && hasFailed && (
                <button
                  type="button"
                  onClick={() =>
                    setFailedStreams((prev) => ({ ...prev, [focusedFeed.id]: false }))
                  }
                  className="mt-3 rounded border border-sky-500/40 bg-sky-500/20 px-3 py-1 font-mono text-xs text-sky-200"
                >
                  Reconnect NDI Stream
                </button>
              )}
            </div>
          )}

          <div className="absolute left-2.5 top-2.5 flex items-center gap-2">
            <span
              className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                streamUrl && !hasFailed
                  ? 'bg-red-500/85 text-white'
                  : 'bg-emerald-500/25 text-emerald-200'
              }`}
            >
              {streamUrl && !hasFailed ? 'NDI · LIVE' : focusedFeed.sourceType.toUpperCase()}
            </span>
            <span className="rounded bg-black/70 px-2 py-0.5 text-xs font-semibold text-slate-100">
              {focusedFeed.label}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setFocusedFeedId(null)}
            className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded border border-slate-600/60 bg-black/75 px-2.5 py-1 text-xs font-semibold text-slate-100 hover:bg-slate-800"
          >
            <Minimize2 className="h-3.5 w-3.5" /> Back to Grid
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Live Network NDI Auto-Discovery Bar */}
      <div className="studio-inset rounded-xl p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-sky-300">
            <Radar className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            LAN NDI Auto-Detect ({ndiSources.length} found)
          </div>
          <div className="flex items-center gap-1.5">
            {!isAdmin && (
              <span className="flex items-center gap-1 font-mono text-[9px] text-slate-500">
                <Lock className="h-2.5 w-2.5" /> Pinning Admin-only
              </span>
            )}
            <button
              type="button"
              disabled={!canOperate}
              onClick={() => void handleScanNdi()}
              className="rounded-lg border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 font-mono text-[10px] text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
            >
              {scanning ? 'Scanning...' : 'Scan NDI'}
            </button>
          </div>
        </div>

        {ndiSources.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ndiSources.map((src) => (
              <button
                key={src.id}
                type="button"
                disabled={!isAdmin}
                onClick={() => void handlePinSource(src)}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 text-[11px] text-slate-200 hover:border-sky-400/50 disabled:cursor-not-allowed disabled:opacity-50"
                title={
                  isAdmin
                    ? `IP ${src.ip}:${src.port} (${src.groups}) — Click to pin live stream`
                    : 'Admin login required to pin or edit video feeds'
                }
              >
                <Pin className="h-3 w-3 text-sky-400" />
                <span>{src.name}</span>
                <span className="font-mono text-[9px] text-slate-500">{src.ip}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="mt-1.5 text-[11px] text-slate-500">
            Listening for <code className="text-slate-400">_ndi._tcp.local</code> and NDI Runtime sources.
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
              onClick={() => setFocusedFeedId(feed.id)}
              className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-md border border-[#18202c] bg-[#06080c] hover:border-sky-500/50"
              title="Click to expand feed to full widget"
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
                        onClick={(e) => {
                          e.stopPropagation();
                          setFailedStreams((prev) => ({ ...prev, [feed.id]: false }));
                        }}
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

                <div className="absolute right-2 top-2 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <span className="rounded bg-black/70 p-1 text-slate-200" title="Expand">
                    <Maximize2 className="h-3 w-3" />
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleRemoveFeed(feed.id);
                      }}
                      className="rounded bg-black/70 p-1 text-slate-400 hover:text-red-400"
                      title="Remove feed (Admin)"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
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
