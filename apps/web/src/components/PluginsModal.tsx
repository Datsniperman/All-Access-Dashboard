import { useEffect, useState } from 'react';
import { Download, Puzzle, X } from 'lucide-react';
import type { CommunityPluginEntry, InstalledPlugin } from '@all-access/protocol';

interface PluginsModalProps {
  onClose: () => void;
}

export function PluginsModal({ onClose }: PluginsModalProps) {
  const [installed, setInstalled] = useState<InstalledPlugin[]>([]);
  const [catalog, setCatalog] = useState<CommunityPluginEntry[]>([]);

  const load = async () => {
    const res = await fetch('/api/plugins');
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
    const res = await fetch('/api/plugins/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pluginId }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        installed: InstalledPlugin[];
        catalog: CommunityPluginEntry[];
      };
      setInstalled(data.installed);
      setCatalog(data.catalog);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-[#1e2633] bg-[#0b0e14] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#18202c] px-4 py-3">
          <div className="flex items-center gap-2">
            <Puzzle className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Plugin Manager & Community Repository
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

        <div className="flex-1 space-y-4 overflow-auto p-4">
          <div>
            <div className="mb-2 font-mono text-[10px] uppercase text-slate-500">
              Installed Sandboxed Plugins ({installed.length})
            </div>
            <div className="space-y-2">
              {installed.map((p) => (
                <div
                  key={p.manifest.id}
                  className="flex items-center justify-between rounded border border-[#18202c] bg-[#080b10] px-3 py-2 text-xs"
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
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                    LOADED
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 font-mono text-[10px] uppercase text-slate-500">
              Community Plugin Repository
            </div>
            <div className="space-y-2">
              {catalog.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded border border-[#18202c] bg-[#080b10] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100">
                      {c.name}{' '}
                      <span className="font-mono text-[10px] text-slate-500">
                        by {c.author} · v{c.version}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">{c.description}</div>
                  </div>
                  {c.installed ? (
                    <span className="shrink-0 rounded border border-emerald-500/30 px-2 py-1 font-mono text-[10px] text-emerald-300">
                      Installed
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleInstall(c.id)}
                      className="flex shrink-0 items-center gap-1 rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      <Download className="h-3 w-3" /> Install
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
