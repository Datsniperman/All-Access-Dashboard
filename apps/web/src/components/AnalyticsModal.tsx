import { useEffect, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import type { PostServiceReport } from '@all-access/protocol';

interface AnalyticsModalProps {
  roomId: string;
  onClose: () => void;
}

function SparkPolyline({
  values,
  color,
  minVal,
  maxVal,
}: {
  values: number[];
  color: string;
  minVal: number;
  maxVal: number;
}) {
  if (values.length < 2) {
    return (
      <div className="flex h-28 items-center justify-center text-xs text-slate-500">
        Insufficient telemetry points yet — run a timer to collect live 1s logs.
      </div>
    );
  }
  const w = 520;
  const h = 110;
  const span = Math.max(1, maxVal - minVal);
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - minVal) / span) * (h - 14) - 7;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full rounded bg-[#050608] p-1">
      <polyline fill="none" stroke={color} strokeWidth="2.2" points={pts} />
    </svg>
  );
}

export function AnalyticsModal({ roomId, onClose }: AnalyticsModalProps) {
  const [report, setReport] = useState<PostServiceReport | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await fetch(`/api/analytics/${encodeURIComponent(roomId)}/report`);
      if (res.ok) setReport((await res.json()) as PostServiceReport);
    })();
  }, [roomId]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[#1e2633] bg-[#0b0e14] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#18202c] px-4 py-3">
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
              Post-Service Analytics & Report — {report?.roomName ?? roomId}
            </h2>
            <p className="text-xs text-slate-400">
              Automated pacing breakdown, 1-second SPL history, and livestream viewer correlation.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/api/analytics/${encodeURIComponent(roomId)}/report.csv`}
              className="flex items-center gap-1.5 rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded border border-[#232d3d] bg-[#111620] px-2.5 py-1 text-xs text-slate-200 hover:bg-[#1a2230]"
            >
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-[#232d3d] p-1 text-slate-400 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-auto p-4">
          {!report ? (
            <div className="py-12 text-center font-mono text-xs text-slate-500">
              Generating report...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 font-mono text-xs tabular-nums">
                <div className="rounded border border-[#18202c] bg-[#080b10] p-3">
                  <div className="text-[10px] uppercase text-slate-500">Planned Total</div>
                  <div className="mt-1 text-lg font-bold text-slate-100">
                    {Math.round(report.totalPlannedSec / 60)}m {report.totalPlannedSec % 60}s
                  </div>
                </div>
                <div className="rounded border border-[#18202c] bg-[#080b10] p-3">
                  <div className="text-[10px] uppercase text-slate-500">Actual Total</div>
                  <div className="mt-1 text-lg font-bold text-slate-100">
                    {Math.round(report.totalActualSec / 60)}m {report.totalActualSec % 60}s
                  </div>
                </div>
                <div className="rounded border border-[#18202c] bg-[#080b10] p-3">
                  <div className="text-[10px] uppercase text-slate-500">Net Service Drift</div>
                  <div
                    className={`mt-1 text-lg font-bold ${
                      report.netDriftSec > 0 ? 'text-amber-400' : 'text-emerald-400'
                    }`}
                  >
                    {report.netDriftSec > 0 ? '+' : ''}
                    {report.netDriftSec}s
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded border border-[#18202c] bg-[#080b10] p-3">
                  <div className="mb-1.5 font-mono text-[10px] uppercase text-sky-300">
                    SPL History (dBA)
                  </div>
                  <SparkPolyline
                    values={report.splSeries.map((s) => s.value)}
                    color="#38bdf8"
                    minVal={60}
                    maxVal={105}
                  />
                </div>
                <div className="rounded border border-[#18202c] bg-[#080b10] p-3">
                  <div className="mb-1.5 font-mono text-[10px] uppercase text-emerald-300">
                    Livestream Viewers (YouTube + Facebook)
                  </div>
                  <SparkPolyline
                    values={report.viewerSeries.map((v) => v.youtube + v.facebook)}
                    color="#22c55e"
                    minVal={0}
                    maxVal={Math.max(
                      100,
                      ...report.viewerSeries.map((v) => v.youtube + v.facebook),
                    )}
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded border border-[#18202c]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#080b10] font-mono text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Service Item</th>
                      <th className="px-3 py-2">Planned</th>
                      <th className="px-3 py-2">Actual</th>
                      <th className="px-3 py-2">Delta</th>
                      <th className="px-3 py-2">Avg SPL</th>
                      <th className="px-3 py-2">Peak SPL</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#141b25] font-mono tabular-nums">
                    {report.itemBreakdown.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-200">
                          {row.title}
                        </td>
                        <td className="px-3 py-2 text-slate-400">{row.plannedSec}s</td>
                        <td className="px-3 py-2 text-slate-200">{row.actualSec}s</td>
                        <td
                          className={`px-3 py-2 font-semibold ${
                            row.deltaSec > 0
                              ? 'text-amber-400'
                              : row.deltaSec < 0
                                ? 'text-sky-400'
                                : 'text-emerald-400'
                          }`}
                        >
                          {row.deltaSec > 0 ? `+${row.deltaSec}s` : `${row.deltaSec}s`}
                        </td>
                        <td className="px-3 py-2 text-slate-300">
                          {row.avgSplDba !== null ? `${row.avgSplDba} dBA` : '--'}
                        </td>
                        <td className="px-3 py-2 text-slate-300">
                          {row.peakSplDba !== null ? `${row.peakSplDba} dBA` : '--'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
