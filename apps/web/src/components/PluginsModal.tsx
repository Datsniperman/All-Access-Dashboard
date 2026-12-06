import { useEffect, useState } from 'react';
import { Download, Lock, Puzzle, X } from 'lucide-react';
import type { CommunityPluginEntry, InstalledPlugin } from '@all-access/protocol';
import { apiFetch, apiJson } from '../lib/api';

interface PluginsModalProps {
  isAdmin: boolean;
  onOpenAuth: () => void;
  onClose: () => void;
}

export function PluginsModal({ isAdmin, onOpenAuth, onClose }: PluginsModalProps) {
  const [installed, setInstalled] = useState<InstalledPlugin[]>([]);
  const [catalog, setCatalog] = useState<CommunityPluginEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const res = await apiFetch('/api/plugins');
    if (res.ok) {
      const data = (await res.json()) as {
        installed: InstalledPlugin[];
        catalog: CommunityPluginEntry[];
      };
      setInstalled(data.installed);
      setCatalog(data.catalog);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleInstall = async (pluginId: string) => {
    if (!isAdmin) return;
    setError(null);
    try {
      const data = await apiJson<{
        installed: InstalledPlugin[];
        catalog: CommunityPluginEntry[];
      }>('/api/plugins/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pluginId }),
      });
      setInstalled(data.installed);
      setCatalog(data.catalog);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to install plugin');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="studio-card glass-modal-enter flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-[28px]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-purple-500/30 bg-purple-500/15 text-purple-300">
              <Puzzle className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                Plugin Manager & Community Catalog
              </h2>
              <p className="text-[11px] text-slate-400">
                Sandboxed telemetry & show-control extensions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-auto p-5">
          {!isAdmin && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-200">
              <span className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0" /> Installing plugins is restricted to Admin accounts.
              </span>
              <button
                type="button"
                onClick={onOpenAuth}
                className="shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
              >
                Admin Sign-In
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <div>
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Installed Sandboxed Plugins ({installed.length})
            </div>
            <div className="space-y-2">
              {installed.map((p) => (
                <div
                  key={p.manifest.id}
                  className="studio-inset flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-100">
                      {p.manifest.name}{' '}
                      <span className="font-mono text-[10px] text-sky-400">
                        v{p.manifest.version}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">{p.manifest.description}</div>
                  </div>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    LOADED
                  </span>
                </div>
              ))}
              {installed.length === 0 && (
                <div className="studio-inset rounded-xl px-3.5 py-4 text-center text-xs text-slate-500">
                  No plugins installed yet. Browse available modules below.
                </div>
              )}
            </div>
          </div>

          <div>
            <div className="mb-2 font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Community Catalog
            </div>
            <div className="space-y-2">
              {catalog.map((entry) => (
                <div
                  key={entry.id}
                  className="studio-inset flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-100">
                      {entry.name}{' '}
                      <span className="font-mono text-[10px] text-slate-500">
                        by {entry.author} · v{entry.version}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">{entry.description}</div>
                  </div>
                  <button
                    type="button"
                    disabled={!isAdmin || entry.installed}
                    onClick={() => void handleInstall(entry.id)}
                    className={`flex shrink-0 items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      entry.installed
                        ? 'border-white/10 bg-white/[0.03] text-slate-500'
                        : 'border-sky-500/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25 disabled:opacity-40'
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {entry.installed ? 'Installed' : 'Install'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
