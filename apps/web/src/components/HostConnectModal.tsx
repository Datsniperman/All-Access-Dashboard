import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Globe,
  Loader2,
  Radar,
  Server,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';
import {
  getHostUrl,
  getRecentHosts,
  isBundledLocalShell,
  normalizeHostUrl,
  probeHostDiscovery,
  setHostUrl,
  type DiscoveredHostInfo,
} from '../lib/api';
import { LiquidBackdrop } from './LiquidBackdrop';

interface HostConnectModalProps {
  required?: boolean;
  onConnected: () => void;
  onClose?: () => void;
}

export function HostConnectModal({
  required = false,
  onConnected,
  onClose,
}: HostConnectModalProps) {
  const [manualInput, setManualInput] = useState(
    () => getHostUrl() || (isBundledLocalShell() ? 'http://192.168.1.100:4740' : window.location.origin),
  );
  const [scanning, setScanning] = useState(false);
  const [connectingUrl, setConnectingUrl] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<DiscoveredHostInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const recent = getRecentHosts();
  const hasNativeAndroid = Boolean(window.AllAccessAndroid?.scanNetwork);

  const upsertHosts = (incoming: DiscoveredHostInfo[]) => {
    setDiscovered((prev) => {
      const map = new Map(prev.map((h) => [h.url, h]));
      for (const h of incoming) map.set(h.url, h);
      return Array.from(map.values());
    });
  };

  const runScan = async () => {
    setScanning(true);
    setError(null);
    setDiscovered([]);

    try {
      // Trigger Android native UDP 4741 + NsdManager + Wi-Fi subnet scanner if available
      if (window.AllAccessAndroid?.scanNetwork) {
        window.AllAccessAndroid.scanNetwork();
      }

      // Probe same-origin, localhost, active host & recent hosts in parallel
      const candidates = new Set<string>();
      if (!isBundledLocalShell() && window.location.origin.startsWith('http')) {
        candidates.add(window.location.origin);
      }
      const saved = getHostUrl();
      if (saved) candidates.add(saved);
      for (const r of recent) candidates.add(r);
      candidates.add('http://127.0.0.1:4740');

      const results = await Promise.all(
        Array.from(candidates).map((url) => probeHostDiscovery(url, 1400)),
      );
      const valid = results.filter((x): x is DiscoveredHostInfo => x !== null);
      upsertHosts(valid);
    } finally {
      setTimeout(() => setScanning(false), hasNativeAndroid ? 1400 : 250);
    }
  };

  useEffect(() => {
    window.__ALL_ACCESS_ON_HOST_DISCOVERED__ = (json: string) => {
      try {
        const list = JSON.parse(json) as DiscoveredHostInfo[];
        if (Array.isArray(list)) {
          upsertHosts(list);
        }
      } catch {
        // Ignore malformed native scan event
      }
    };
    void runScan();
    return () => {
      delete window.__ALL_ACCESS_ON_HOST_DISCOVERED__;
    };
  }, []);

  const connectToUrl = async (rawUrl: string) => {
    const normalized = normalizeHostUrl(rawUrl);
    if (!normalized) return;
    setConnectingUrl(normalized);
    setError(null);
    try {
      const probed = await probeHostDiscovery(normalized, 2500);
      if (!probed) {
        setError(
          `Could not verify All Access server at ${normalized}. Check port 4740 and Wi-Fi subnet.`,
        );
        return;
      }
      setHostUrl(normalized);
      onConnected();
      onClose?.();
    } finally {
      setConnectingUrl(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <LiquidBackdrop />
      <div className="studio-card glass-modal-enter flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-[28px]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/15 text-cyan-300">
              {hasNativeAndroid ? (
                <Smartphone className="h-4 w-4" />
              ) : (
                <Wifi className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                Connect to Production Host
              </h2>
              <p className="text-[11px] text-slate-400">
                Auto-scans your connected Wi-Fi / LAN for All Access Core Servers
              </p>
            </div>
          </div>
          {!required && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex-1 space-y-4 overflow-auto p-5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-sky-300">
              <Radar className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
              Discovered Network Hosts ({discovered.length})
            </span>
            <button
              type="button"
              disabled={scanning}
              onClick={() => void runScan()}
              className="liquid-btn touch-chip flex min-h-[38px] items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 text-xs font-semibold text-white disabled:opacity-50"
            >
              {scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radar className="h-3.5 w-3.5" />}
              {scanning ? 'Scanning LAN...' : 'Scan Network'}
            </button>
          </div>

          <div className="space-y-2">
            {discovered.map((host) => (
              <button
                key={host.url}
                type="button"
                disabled={connectingUrl !== null}
                onClick={() => void connectToUrl(host.url)}
                className="studio-inset flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left transition-colors hover:border-sky-400/50 hover:bg-sky-500/10"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Server className="h-4 w-4 shrink-0 text-emerald-400" />
                    <span className="truncate text-xs font-bold text-slate-100">
                      {host.organizationName}
                    </span>
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[9px] uppercase text-sky-300">
                      {host.scaleTier}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-[11px] text-slate-400">
                    {host.url} {host.hostname ? `· ${host.hostname}` : ''}
                    {host.roomCount ? ` · ${host.roomCount} rooms` : ''}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {host.latencyMs !== undefined && (
                    <span className="font-mono text-[10px] text-emerald-300">
                      {host.latencyMs}ms
                    </span>
                  )}
                  <CheckCircle2 className="h-4 w-4 text-sky-400" />
                </div>
              </button>
            ))}

            {discovered.length === 0 && !scanning && (
              <div className="studio-inset rounded-xl px-4 py-5 text-center text-xs text-slate-400">
                No host found automatically yet. Ensure this device and your host PC are on the same
                Wi-Fi/VLAN, or enter the host IP below.
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void connectToUrl(manualInput);
            }}
            className="studio-inset space-y-2 rounded-xl p-3.5 text-xs"
          >
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-slate-400">
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              Direct IP / Host URL
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="192.168.1.50:4740"
                className="studio-input min-w-0 flex-1 px-3 py-2 font-mono text-xs"
              />
              <button
                type="submit"
                disabled={connectingUrl !== null}
                className="rounded-lg bg-emerald-500/20 px-4 py-2 font-semibold text-emerald-100 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30 disabled:opacity-50"
              >
                {connectingUrl ? 'Checking...' : 'Connect'}
              </button>
            </div>
          </form>

          {recent.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-slate-500">Recent Hosts</div>
              <div className="flex flex-wrap gap-1.5">
                {recent.map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => void connectToUrl(u)}
                    className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-slate-300 hover:border-sky-400/40"
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
