import { createContext, useContext, useEffect, useState } from 'react';
import { getSavedPerfSetting, resolvePerfTier } from '../lib/performance';

const ClockOffsetContext = createContext<number>(0);

export const ClockOffsetProvider = ClockOffsetContext.Provider;

export function useClockOffset(): number {
  return useContext(ClockOffsetContext);
}

/**
 * Leaf-scoped synchronized clock hook.
 * Only ticks when `active` is true AND the document is visible, preventing
 * background or idle timers from burning React/GPU cycles on low-end devices.
 */
export function useSyncedClock(
  clockOffsetMsOverride?: number,
  intervalMs = 250,
  active = true,
): number {
  const ctxOffset = useContext(ClockOffsetContext);
  const offset = clockOffsetMsOverride ?? ctxOffset;
  const [nowMs, setNowMs] = useState<number>(() => Date.now() + offset);

  useEffect(() => {
    setNowMs(Date.now() + offset);
    if (!active) return undefined;

    const perfTier = resolvePerfTier(getSavedPerfSetting());
    const effectiveInterval = perfTier === 'low' ? Math.max(intervalMs, 500) : intervalMs;
    let id: number | null = null;

    const start = () => {
      if (id !== null) return;
      id = window.setInterval(() => {
        setNowMs(Date.now() + offset);
      }, effectiveInterval);
    };

    const stop = () => {
      if (id !== null) {
        clearInterval(id);
        id = null;
      }
    };

    const onVisChange = () => {
      if (document.hidden) {
        stop();
      } else {
        setNowMs(Date.now() + offset);
        start();
      }
    };

    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [offset, intervalMs, active]);

  return nowMs;
}
