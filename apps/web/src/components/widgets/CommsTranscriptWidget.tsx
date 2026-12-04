import { useState } from 'react';
import { Send } from 'lucide-react';
import type { CommsTranscriptLine } from '@all-access/protocol';

interface CommsTranscriptWidgetProps {
  lines: CommsTranscriptLine[];
}

export function CommsTranscriptWidget({ lines }: CommsTranscriptWidgetProps) {
  const [draft, setDraft] = useState('');

  const submitLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    await fetch('/api/comms/transcript', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        speaker: 'FOH Local',
        channel: 'Production A',
        text: draft.trim(),
        source: 'asio_stt',
      }),
    });
    setDraft('');
  };

  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-auto pr-1">
        {lines.map((line) => (
          <div
            key={line.id}
            className="rounded border border-[#18202c] bg-[#080b10] px-2.5 py-1.5 text-xs"
          >
            <div className="flex items-center justify-between font-mono text-[10px]">
              <span className="font-semibold text-sky-300">
                {line.speaker} · <span className="text-slate-500">{line.channel}</span>
              </span>
              <span className="text-slate-500">
                {new Date(line.ts).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              </span>
            </div>
            <div className="mt-0.5 text-slate-200">{line.text}</div>
          </div>
        ))}
      </div>

      <form onSubmit={(e) => void submitLine(e)} className="flex gap-1.5">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Log comms / STT test caption..."
          className="min-w-0 flex-1 rounded border border-[#1e2633] bg-[#080b10] px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded border border-sky-500/40 bg-sky-500/20 px-2.5 py-1 text-sky-200 hover:bg-sky-500/30"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
