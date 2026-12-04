import type { InstalledPlugin } from '@all-access/protocol';

interface PluginWidgetProps {
  plugins: InstalledPlugin[];
}

export function PluginWidget({ plugins }: PluginWidgetProps) {
  if (plugins.length === 0) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-slate-500">
        No local plugins loaded. Open Plugins Manager to install one.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {plugins.map((p) => (
        <div
          key={p.manifest.id}
          className="rounded border border-[#18202c] bg-[#080b10] p-2.5 text-xs"
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sky-300">{p.manifest.name}</span>
            <span className="font-mono text-[10px] text-emerald-400">
              v{p.manifest.version}
            </span>
          </div>
          {p.lastOutput && (
            <div className="mt-1.5 rounded bg-[#050608] px-2 py-1.5 font-mono text-[11px] text-slate-200">
              {String(p.lastOutput.headline ?? '')} —{' '}
              <span className="text-emerald-300">{String(p.lastOutput.status ?? '')}</span>
            </div>
          )}
          {p.error && <div className="mt-1 text-[11px] text-red-400">{p.error}</div>}
        </div>
      ))}
    </div>
  );
}
