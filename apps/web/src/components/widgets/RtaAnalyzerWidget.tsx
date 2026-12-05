import { useEffect, useRef } from 'react';
import type { RtaSmoothing, RtaSpectrumFrame } from '@all-access/protocol';
import { getSavedPerfSetting, resolvePerfTier } from '../../lib/performance';

interface RtaAnalyzerWidgetProps {
  spectrum: RtaSpectrumFrame;
  onChangeSmoothing: (smoothing: RtaSmoothing) => void;
  onToggleSimulation: (enabled: boolean) => void;
}

const FREQ_LABELS = [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
const PAD_LEFT = 26;
const PAD_BOTTOM = 18;

export function RtaAnalyzerWidget({
  spectrum,
  onChangeSmoothing,
  onToggleSimulation,
}: RtaAnalyzerWidgetProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gradientRef = useRef<CanvasGradient | null>(null);
  const dimsRef = useRef({ width: 0, height: 0, dpr: 1 });
  const peakHoldRef = useRef<number[]>([]);
  const spectrumRef = useRef<RtaSpectrumFrame>(spectrum);
  const dirtyRef = useRef(true);
  const rafIdRef = useRef<number | null>(null);
  const lastDrawMsRef = useRef(0);

  spectrumRef.current = spectrum;
  dirtyRef.current = true;

  // Allocate canvas backing store & pre-rendered static grid ONLY on resize
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const rebuildGridCache = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width === 0 || height === 0) return;

      const perf = resolvePerfTier(getSavedPerfSetting());
      const dpr = perf === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 2);

      dimsRef.current = { width, height, dpr };
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const gridCanvas = gridCanvasRef.current ?? document.createElement('canvas');
      gridCanvasRef.current = gridCanvas;
      gridCanvas.width = canvas.width;
      gridCanvas.height = canvas.height;

      const gctx = gridCanvas.getContext('2d');
      if (!gctx) return;

      gctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      gctx.fillStyle = '#06080c';
      gctx.fillRect(0, 0, width, height);

      const plotW = width - PAD_LEFT - 6;
      const plotH = height - PAD_BOTTOM - 8;

      gctx.strokeStyle = '#151d29';
      gctx.fillStyle = '#64748b';
      gctx.font = '9px monospace';
      gctx.lineWidth = 1;

      for (const db of [-15, -30, -45, -60, -75]) {
        const y = 6 + ((0 - db) / 90) * plotH;
        gctx.beginPath();
        gctx.moveTo(PAD_LEFT, y);
        gctx.lineTo(width - 6, y);
        gctx.stroke();
        gctx.fillText(String(db), 2, y + 3);
      }

      const freqToX = (hz: number) =>
        PAD_LEFT + (Math.log10(Math.max(20, Math.min(20000, hz)) / 20) / 3) * plotW;

      for (const hz of FREQ_LABELS) {
        const x = freqToX(hz);
        gctx.beginPath();
        gctx.moveTo(x, 6);
        gctx.lineTo(x, 6 + plotH);
        gctx.stroke();
        const label = hz >= 1000 ? `${hz / 1000}k` : String(hz);
        gctx.fillText(label, x - 8, height - 4);
      }

      const mainCtx = canvas.getContext('2d');
      if (mainCtx) {
        mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const grad = mainCtx.createLinearGradient(0, 6, 0, 6 + plotH);
        grad.addColorStop(0, '#ef4444');
        grad.addColorStop(0.35, '#f59e0b');
        grad.addColorStop(0.65, '#38bdf8');
        grad.addColorStop(1, '#0ea5e9');
        gradientRef.current = grad;
      }

      dirtyRef.current = true;
    };

    rebuildGridCache();
    const ro = new ResizeObserver(rebuildGridCache);
    ro.observe(container);
    return () => ro.disconnect();
  }, []);

  // On-demand animation frame painter: blits cached grid, uses single shared gradient, sleeps when idle
  useEffect(() => {
    const drawFrame = (ts: number) => {
      rafIdRef.current = null;
      if (document.hidden) return;

      const perf = resolvePerfTier(getSavedPerfSetting());
      const minIntervalMs = perf === 'low' ? 50 : 16;
      if (ts - lastDrawMsRef.current < minIntervalMs) {
        if (dirtyRef.current) {
          rafIdRef.current = window.requestAnimationFrame(drawFrame);
        }
        return;
      }

      const canvas = canvasRef.current;
      const gridCanvas = gridCanvasRef.current;
      const { width, height, dpr } = dimsRef.current;
      if (!canvas || !gridCanvas || width === 0 || height === 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      lastDrawMsRef.current = ts;
      dirtyRef.current = false;

      // Single fast blit of cached static axes & gridlines
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(gridCanvas, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const bands = spectrumRef.current.bands;
      if (bands.length === 0) return;

      const plotW = width - PAD_LEFT - 6;
      const plotH = height - PAD_BOTTOM - 8;
      const freqToX = (hz: number) =>
        PAD_LEFT + (Math.log10(Math.max(20, Math.min(20000, hz)) / 20) / 3) * plotW;

      if (peakHoldRef.current.length !== bands.length) {
        peakHoldRef.current = bands.map((b) => b.magnitudeDb);
      }

      const barW = Math.max(2, plotW / bands.length - 1.5);
      if (gradientRef.current) {
        ctx.fillStyle = gradientRef.current;
      }

      let stillDecaying = false;
      for (let i = 0; i < bands.length; i++) {
        const b = bands[i];
        const x = freqToX(b.freqHz) - barW / 2;
        const norm = Math.max(0, Math.min(1, (b.magnitudeDb + 90) / 90));
        const barH = norm * plotH;
        ctx.fillRect(x, 6 + plotH - barH, barW, barH);

        const prevPeak = peakHoldRef.current[i] ?? -90;
        if (b.magnitudeDb >= prevPeak) {
          peakHoldRef.current[i] = b.magnitudeDb;
        } else if (prevPeak - b.magnitudeDb > 0.4) {
          peakHoldRef.current[i] = prevPeak - (perf === 'low' ? 0.7 : 0.35);
          stillDecaying = true;
        }
      }

      ctx.strokeStyle = 'rgba(248, 250, 252, 0.7)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < bands.length; i++) {
        const x = freqToX(bands[i].freqHz);
        const peakDb = peakHoldRef.current[i] ?? bands[i].magnitudeDb;
        const norm = Math.max(0, Math.min(1, (peakDb + 90) / 90));
        const y = 6 + plotH - norm * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      if (stillDecaying) {
        rafIdRef.current = window.requestAnimationFrame(drawFrame);
      }
    };

    if (rafIdRef.current === null) {
      rafIdRef.current = window.requestAnimationFrame(drawFrame);
    }

    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [spectrum]);

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
        <span className="truncate text-slate-400">{spectrum.sourceLabel}</span>
        <div className="flex items-center gap-1">
          {(['1/3', '1/6', '1/12'] as RtaSmoothing[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChangeSmoothing(mode)}
              className={`rounded-lg border px-2 py-0.5 transition-colors ${
                spectrum.smoothing === mode
                  ? 'border-sky-500/60 bg-sky-500/20 text-sky-200'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode}
            </button>
          ))}
          {spectrum.bands.length === 0 && (
            <button
              type="button"
              onClick={() => onToggleSimulation(true)}
              className="rounded-lg border border-sky-500/35 bg-sky-500/15 px-2 py-0.5 text-sky-200 hover:bg-sky-500/25"
            >
              Pink Noise
            </button>
          )}
        </div>
      </div>
      <div
        ref={containerRef}
        className="studio-inset min-h-0 flex-1 overflow-hidden rounded-xl"
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>
    </div>
  );
}
