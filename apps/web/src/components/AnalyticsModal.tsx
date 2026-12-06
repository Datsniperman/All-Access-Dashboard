import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Info,
  Printer,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import type { AuditLogEntry, PostServiceReport, ProductionNote } from '@all-access/protocol';
import { apiFetch, apiJson, apiUrl } from '../lib/api';

interface AnalyticsModalProps {
  roomId: string;
  notes: ProductionNote[];
  auditLog: AuditLogEntry[];
  isAdmin: boolean;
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
        Insufficient telemetry points yet — start a show timer to collect 1s telemetry.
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
    <svg viewBox={`0 0 ${w} ${h}`} className="studio-inset h-28 w-full rounded-lg p-1.5">
      <polyline fill="none" stroke={color} strokeWidth="2.4" points={pts} />
    </svg>
  );
}

export function AnalyticsModal({
  roomId,
  notes,
  auditLog,
  isAdmin,
  onClose,
}: AnalyticsModalProps) {
  const [tab, setTab] = useState<'report' | 'notes' | 'audit'>('report');
  const [report, setReport] = useState<PostServiceReport | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await apiFetch(`/api/analytics/${encodeURIComponent(roomId)}/report`);
      if (res.ok) setReport((await res.json()) as PostServiceReport);
    })();
  }, [roomId]);

  const handleClearAudit = async () => {
    if (!isAdmin) return;
    await apiJson('/api/audit', { method: 'DELETE' });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
      <div className="studio-card glass-modal-enter flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[28px]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-100">
                Reports, Incidents & Audit — {report?.roomName ?? roomId}
              </h2>
              <p className="text-[11px] text-slate-400">
                Post-service pacing deltas, SPL/viewer history, production notes & admin security log
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={apiUrl(`/api/analytics/${encodeURIComponent(roomId)}/report.csv`)}
              className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.08]"
            >
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Modal Sub-Tabs */}
        <div className="flex gap-1.5 border-b border-white/[0.07] bg-black/25 px-5 py-2 text-xs">
          {[
            ['report', 'Pacing & Telemetry'],
            ['notes', `Shift Notes (${notes.length})`],
            ['audit', `Admin & Security Audit (${auditLog.length})`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id as typeof tab)}
              className={`rounded-lg px-3 py-1 font-medium transition-colors ${
                tab === id
                  ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/40'
                  : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-auto p-5">
          {tab === 'report' &&
            (!report ? (
              <div className="py-12 text-center font-mono text-xs text-slate-500">
                Generating report...
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3 font-mono text-xs tabular-nums">
                  <div className="studio-inset rounded-xl p-3.5">
                    <div className="text-[10px] uppercase text-slate-500">Planned Total</div>
                    <div className="mt-1 text-xl font-bold text-slate-100">
                      {Math.round(report.totalPlannedSec / 60)}m {report.totalPlannedSec % 60}s
                    </div>
                  </div>
                  <div className="studio-inset rounded-xl p-3.5">
                    <div className="text-[10px] uppercase text-slate-500">Actual Total</div>
                    <div className="mt-1 text-xl font-bold text-slate-100">
                      {Math.round(report.totalActualSec / 60)}m {report.totalActualSec % 60}s
                    </div>
                  </div>
                  <div className="studio-inset rounded-xl p-3.5">
                    <div className="text-[10px] uppercase text-slate-500">Net Service Drift</div>
                    <div
                      className={`mt-1 text-xl font-bold ${
                        report.netDriftSec > 0 ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {report.netDriftSec > 0 ? '+' : ''}
                      {report.netDriftSec}s
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="studio-inset rounded-xl p-3.5">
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
                  <div className="studio-inset rounded-xl p-3.5">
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

                <div className="studio-inset overflow-x-auto rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.06] font-mono text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5">Service Item</th>
                        <th className="px-3.5 py-2.5">Planned</th>
                        <th className="px-3.5 py-2.5">Actual</th>
                        <th className="px-3.5 py-2.5">Delta</th>
                        <th className="px-3.5 py-2.5">Avg SPL</th>
                        <th className="px-3.5 py-2.5">Peak SPL</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                      {report.itemBreakdown.map((row) => (
                        <tr key={row.id}>
                          <td className="px-3.5 py-2 font-sans font-semibold text-slate-200">
                            {row.title}
                          </td>
                          <td className="px-3.5 py-2 text-slate-400">{row.plannedSec}s</td>
                          <td className="px-3.5 py-2 text-slate-200">{row.actualSec}s</td>
                          <td
                            className={`px-3.5 py-2 font-semibold ${
                              row.deltaSec > 0
                                ? 'text-amber-400'
                                : row.deltaSec < 0
                                  ? 'text-sky-400'
                                  : 'text-emerald-400'
                            }`}
                          >
                            {row.deltaSec > 0 ? `+${row.deltaSec}s` : `${row.deltaSec}s`}
                          </td>
                          <td className="px-3.5 py-2 text-slate-300">
                            {row.avgSplDba !== null ? `${row.avgSplDba} dBA` : '--'}
                          </td>
                          <td className="px-3.5 py-2 text-slate-300">
                            {row.peakSplDba !== null ? `${row.peakSplDba} dBA` : '--'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ))}

          {tab === 'notes' && (
            <div className="space-y-2">
              {notes.map((n) => (
                <div
                  key={n.id}
                  className="studio-inset flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  {n.severity === 'issue' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  ) : n.severity === 'resolved' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-slate-100">{n.text}</div>
                    <div className="mt-1 font-mono text-[10px] text-slate-500">
                      [{n.category.toUpperCase()}] {n.author} · {n.roomId} ·{' '}
                      {new Date(n.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
              {notes.length === 0 && (
                <div className="py-10 text-center text-xs text-slate-500">
                  No production notes logged.
                </div>
              )}
            </div>
          )}

          {tab === 'audit' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Shield className="h-3.5 w-3.5 text-sky-400" />
                  Records all Admin configuration edits, logins, and layout changes.
                </span>
                {isAdmin && auditLog.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearAudit()}
                    className="flex items-center gap-1 rounded-lg border border-red-500/35 bg-red-500/15 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-500/25"
                  >
                    <Trash2 className="h-3 w-3" /> Clear Audit Log
                  </button>
                )}
              </div>

              <div className="studio-inset overflow-x-auto rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/[0.06] font-mono text-[10px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Time</th>
                      <th className="px-3 py-2">Actor</th>
                      <th className="px-3 py-2">Action</th>
                      <th className="px-3 py-2">Target</th>
                      <th className="px-3 py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05] font-mono text-[11px]">
                    {auditLog.map((entry) => (
                      <tr key={entry.id}>
                        <td className="px-3 py-2 text-slate-500">
                          {new Date(entry.ts).toLocaleTimeString()}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-semibold text-slate-200">
                            @{entry.actorUsername}
                          </span>{' '}
                          <span className="rounded bg-white/[0.06] px-1 text-[9px] uppercase text-sky-300">
                            {entry.actorRole}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-sky-300">{entry.action}</td>
                        <td className="px-3 py-2 text-slate-300">{entry.target}</td>
                        <td className="px-3 py-2 font-sans text-slate-400">{entry.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
