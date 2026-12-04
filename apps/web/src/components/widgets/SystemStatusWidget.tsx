import { useState } from 'react';
import { Check, Copy, Globe, Server } from 'lucide-react';
import type { SystemHealth } from '@all-access/protocol';

interface SystemStatusWidgetProps {
  health: SystemHealth;
}

export function SystemStatusWidget({ health }: SystemStatusWidgetProps) {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      setTimeout(() => setCopiedUrl(null), 1500);
    } catch {
      // Clipboard may be unavailable in non-HTTPS contexts
    }
  };

  return (
    <div className="flex h-full flex-col justify-between gap-3">
      <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums">
        <div className="rounded border border-[#18202c] bg-[#080b10] p-2">
          <div className="flex items-center gap-1.5 text-[10px] uppercase text-slate-500">
            <Server className="h-3 w-3 text-sky-400" /> Core Uptime
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-100">{health.uptimeSec}s</div>
        </div>
        <div className="rounded border border-[#18202c] bg-[#080b10] p-2">
          <div className="text-[10px] uppercase text-slate-500">LAN Displays</div>
          <div className="mt-1 text-sm font-semibold text-emerald-400">
            {health.connectedClients} Connected
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          <Globe className="h-3 w-3 text-sky-400" /> Open on Secondary FOH / Stage Displays
        </div>
        <div className="flex flex-col gap-1.5">
          {health.lanUrls.map((url) => (
            <div
              key={url}
              className="flex items-center justify-between gap-2 rounded border border-[#18202c] bg-[#080b10] px-2.5 py-1.5 font-mono text-[11px]"
            >
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="truncate text-sky-300 hover:underline"
              >
                {url}
              </a>
              <button
                type="button"
                onClick={() => copyUrl(url)}
                className="shrink-0 rounded border border-[#232d3d] bg-[#111620] p-1 text-slate-400 hover:text-slate-100"
                title="Copy LAN URL"
              >
                {copiedUrl === url ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-[#161e2b] pt-2 font-mono text-[10px] text-slate-500">
        <span>HOST: {health.platform}</span>
        <span>ENGINE v{health.serverVersion}</span>
      </div>
    </div>
  );
}
