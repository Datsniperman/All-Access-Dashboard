import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Plug, XCircle } from 'lucide-react';
import type { IntegrationConfigRecord } from '@all-access/protocol';
import type { IntegrationGuide } from '../data/setupGuides';

interface IntegrationConfigCardProps {
  guide: IntegrationGuide;
  record?: IntegrationConfigRecord;
  defaultOpenGuide?: boolean;
  onSaved?: () => void;
}

export function IntegrationConfigCard({
  guide,
  record,
  defaultOpenGuide = false,
  onSaved,
}: IntegrationConfigCardProps) {
  const [enabled, setEnabled] = useState<boolean>(record?.enabled ?? false);
  const [values, setValues] = useState<Record<string, unknown>>(record?.config ?? {});
  const [showGuide, setShowGuide] = useState(defaultOpenGuide);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleSave = async (nextEnabled = enabled) => {
    setSaving(true);
    try {
      await fetch('/api/integrations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: guide.provider,
          enabled: nextEnabled,
          config: values,
        }),
      });
      onSaved?.();
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      await handleSave(enabled);
      const res = await fetch('/api/integrations/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: guide.provider, config: values }),
      });
      const data = (await res.json()) as { ok: boolean; message: string };
      setTestResult(data);
    } catch {
      setTestResult({ ok: false, message: 'Request to Core Server failed.' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="rounded-lg border border-[#1e2633] bg-[#080b10] p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-bold text-slate-100">{guide.title}</h4>
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="flex items-center gap-0.5 rounded bg-[#111620] px-1.5 py-0.5 text-[10px] font-medium text-sky-300 hover:bg-[#1a2230]"
            >
              {showGuide ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
              How to link
            </button>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">{guide.summary}</p>
        </div>

        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-300">
          <input
            type="checkbox"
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
        <ol className="mt-2.5 list-decimal space-y-1 rounded border border-[#161e2b] bg-[#050608] py-2 pl-6 pr-3 text-[11px] text-slate-300">
          {guide.steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
      )}

      <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {guide.fields.map((field) => {
          const rawVal = values[field.key];
          if (field.type === 'boolean') {
            return (
              <label
                key={field.key}
                className="flex items-center gap-2 rounded border border-[#18202c] bg-[#0b0e14] px-2.5 py-1.5 text-[11px] text-slate-200 sm:col-span-2"
              >
                <input
                  type="checkbox"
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

          return (
            <label key={field.key} className="flex flex-col gap-1 text-[10px] text-slate-400">
              <span className="font-mono uppercase">{field.label}</span>
              <input
                type={field.type}
                value={rawVal === undefined || rawVal === null ? '' : String(rawVal)}
                placeholder={field.placeholder}
                onChange={(e) =>
                  setValues((prev) => ({
                    ...prev,
                    [field.key]:
                      field.type === 'number' ? Number(e.target.value) : e.target.value,
                  }))
                }
                className="rounded border border-[#1e2633] bg-[#0b0e14] px-2 py-1 font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
              />
            </label>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-[11px]">
          {testResult && (
            <div
              className={`flex items-center gap-1.5 ${
                testResult.ok ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{testResult.message}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTest()}
            className="flex items-center gap-1 rounded border border-[#232d3d] bg-[#111620] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-[#1a2230] disabled:opacity-50"
          >
            <Plug className="h-3 w-3 text-sky-400" />
            {testing ? 'Testing...' : 'Test Connection'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave(enabled)}
            className="rounded border border-sky-500/40 bg-sky-500/20 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/30 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
