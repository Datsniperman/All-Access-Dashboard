import { useEffect, useRef } from 'react';
import type { RtaSmoothing, RtaSpectrumFrame } from '@all-access/protocol';

interface RtaAnalyzerWidgetProps {
  spectrum: RtaSpectrumFrame;
  onChangeSmoothing: (smoothing: RtaSmoothing) => void;
  onToggleSimulation: (enabled: boolean) => void;
}

const FREQ_LABELS = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export function RtaAnalyzerWidget({
  spectrum,
  onChangeSmoothing,
  onToggleSimulation,
}: RtaAnalyzerWidgetProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakHoldRef = useRef<number[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Pitch-black background
    ctx.fillStyle = '#06080c';
    ctx.fillRect(0, 0, width, height);

    const padLeft = 26;
    const padBottom = 18;
    const plotW = width - padLeft - 6;
    const plotH = height - padBottom - 8;

    // dB horizontal gridlines (-90 to 0 dB)
    ctx.strokeStyle = '#151d29';
    ctx.fillStyle = '#64748b';
    ctx.font = '9px monospace';
    ctx.lineWidth = 1;
    for (const db of [-15, -30, -45, -60, -75]) {
      const y = 6 + ((0 - db) / 90) * plotH;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - 6, y);
      ctx.stroke();
      ctx.fillText(String(db), 2, y + 3);
    }

    // Logarithmic frequency gridlines
    const freqToX = (hz: number) =>
      padLeft + (Math.log10(Math.max(20, Math.min(20000, hz)) / 20) / 3) * plotW;

    for (const hz of FREQ_LABELS) {
      const x = freqToX(hz);
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x, 6 + plotH);
      ctx.stroke();
      const label = hz >= 1000 ? `${hz / 1000}k` : String(hz);
      ctx.fillText(label, x - 8, height - 4);
    }

    const bands = spectrum.bands;
    if (bands.length === 0) return;

    if (peakHoldRef.current.length !== bands.length) {
      peakHoldRef.current = bands.map((b) => b.magnitudeDb);
    }

    // Draw spectrum bars + peak hold line
    const barW = Math.max(2, plotW / bands.length - 1.5);
    bands.forEach((b, idx) => {
      const x = freqToX(b.freqHz) - barW / 2;
      const norm = Math.max(0, Math.min(1, (b.magnitudeDb + 90) / 90));
      const barH = norm * plotH;
      const y = 6 + plotH - barH;

      const grad = ctx.createLinearGradient(0, 6, 0, 6 + plotH);
      grad.addColorStop(0, '#ef4444');
      grad.addColorStop(0.35, '#f59e0b');
      grad.addColorStop(0.65, '#38bdf8');
      grad.addColorStop(1, '#0ea5e9');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, barW, barH);

      const prevPeak = peakHoldRef.current[idx] ?? -90;
      const nextPeak = b.magnitudeDb >= prevPeak ? b.magnitudeDb : prevPeak - 0.35;
      peakHoldRef.current[idx] = nextPeak;
    });

    // Peak hold overlay curve
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    bands.forEach((b, idx) => {
      const x = freqToX(b.freqHz);
      const peakDb = peakHoldRef.current[idx] ?? b.magnitudeDb;
      const norm = Math.max(0, Math.min(1, (peakDb + 90) / 90));
      const y = 6 + plotH - norm * plotH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }, [spectrum]);

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono">
        <span className="truncate text-slate-400">{spectrum.sourceLabel}</span>
        <div className="flex items-center gap-1">
          {(['1/3', '1/6', '1/12'] as RtaSmoothing[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChangeSmoothing(mode)}
              className={`rounded border px-1.5 py-0.5 ${
                spectrum.smoothing === mode
                  ? 'border-sky-500/60 bg-sky-500/20 text-sky-200'
                  : 'border-[#1e2633] bg-[#0e131b] text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode}
            </button>
          ))}
          {spectrum.bands.length === 0 && (
            <button
              type="button"
              onClick={() => onToggleSimulation(true)}
              className="rounded border border-sky-500/30 bg-sky-500/15 px-1.5 py-0.5 text-sky-200"
            >
              Pink Noise
            </button>
          )}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden rounded border border-[#161e2b] bg-[#06080c]">
        <canvas ref={canvasRef} className="h-full w-full" />
      </div>
    </div>
  );
}
