import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Lock, Plug, XCircle } from 'lucide-react';
import type { IntegrationConfigRecord } from '@all-access/protocol';
import type { IntegrationGuide } from '../data/setupGuides';
import { apiFetch } from '../lib/api';

interface IntegrationConfigCardProps {
  guide: IntegrationGuide;
  record?: IntegrationConfigRecord;
  defaultOpenGuide?: boolean;
  readOnly?: boolean;
  onSaved?: () => void;
}

export function IntegrationConfigCard({
  guide,
  record,
  defaultOpenGuide = false,
  readOnly = false,
  onSaved,
}: IntegrationConfigCardProps) {
  const [enabled, setEnabled] = useState<boolean>(record?.enabled ?? false);
  const [values, setValues] = useState<Record<string, unknown>>(record?.config ?? {});
  const [showGuide, setShowGuide] = useState(defaultOpenGuide);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSave = async (nextEnabled = enabled) => {
    if (readOnly) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await apiFetch('/api/integrations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: guide.provider,
          enabled: nextEnabled,
          config: values,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setStatusMsg({ ok: false, message: err.error || `HTTP ${res.status}` });
        return;
      }
      setStatusMsg({ ok: true, message: 'Saved configuration.' });
      onSaved?.();
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (readOnly) return;
    setTesting(true);
    setStatusMsg(null);
    try {
      await handleSave(enabled);
      const res = await apiFetch('/api/integrations/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: guide.provider, config: values }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok) {
        setStatusMsg({ ok: false, message: data.error || 'Admin permission required.' });
      } else {
        setStatusMsg({ ok: Boolean(data.ok), message: data.message ?? 'Checked.' });
      }
    } catch {
      setStatusMsg({ ok: false, message: 'Request to Core Server failed.' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="studio-inset rounded-xl p-3.5 transition-colors hover:border-white/15">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-bold text-slate-100">{guide.title}</h4>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[9px] font-bold uppercase ${
                enabled
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                  : 'bg-white/[0.04] text-slate-500'
              }`}
            >
              {enabled ? 'Enabled' : 'Disabled'}
            </span>
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="flex items-center gap-0.5 rounded-md bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-sky-300 hover:bg-white/[0.08]"
            >
              {showGuide ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
              Setup Guide
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-400">{guide.summary}</p>
        </div>

        <label
          className={`flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] font-medium text-slate-300 ${
            readOnly ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-white/[0.06]'
          }`}
        >
          <input
            type="checkbox"
            disabled={readOnly}
            checked={enabled}
            onChange={(e) => {
              const next = e.target.checked;
              setEnabled(next);
              void handleSave(next);
            }}
            className="accent-sky-400"
          />
          Auto-Connect
        </label>
      </div>

      {showGuide && (
        <ol className="mt-2.5 list-decimal space-y-1 rounded-lg border border-white/[0.06] bg-black/40 py-2.5 pl-6 pr-3 text-[11px] text-slate-300">
          {guide.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      )}

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {guide.fields.map((field) => {
          const rawVal = values[field.key];
          if (field.type === 'boolean') {
            return (
              <label
                key={field.key}
                className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-slate-200 sm:col-span-2"
              >
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={Boolean(rawVal)}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [field.key]: e.target.checked }))
                  }
                  className="accent-sky-400"
                />
                {field.label}
              </label>
            );
          }

          const maskedValue =
            readOnly && field.type === 'password' && rawVal
              ? '••••••••••••'
              : rawVal === undefined || rawVal === null
                ? ''
                : String(rawVal);

          return (
            <label key={field.key} className="flex flex-col gap-1 text-[10px] text-slate-400">
              <span className="font-mono uppercase">{field.label}</span>
              <input
                type={field.type}
                disabled={readOnly}
                value={maskedValue}
                placeholder={field.placeholder}
                onChange={(e) =>
                  setValues((prev) => ({
                    ...prev,
                    [field.key]:
                      field.type === 'number' ? Number(e.target.value) : e.target.value,
                  }))
                }
                className="studio-input px-2.5 py-1.5 font-mono text-xs placeholder:text-slate-600 disabled:opacity-50"
              />
            </label>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-[11px]">
          {statusMsg ? (
            <div
              className={`flex items-center gap-1.5 ${
                statusMsg.ok ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {statusMsg.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{statusMsg.message}</span>
            </div>
          ) : readOnly ? (
            <span className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
              <Lock className="h-3 w-3" /> Read-only · Admin required to edit
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={readOnly || testing}
            onClick={() => void handleTest()}
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/[0.08] disabled:opacity-40"
          >
            <Plug className="h-3 w-3 text-sky-400" />
            {testing ? 'Testing...' : 'Test Link'}
          </button>
          <button
            type="button"
            disabled={readOnly || saving}
            onClick={() => void handleSave(enabled)}
            className="rounded-lg border border-sky-500/40 bg-sky-500/20 px-3 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/30 disabled:opacity-40"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
