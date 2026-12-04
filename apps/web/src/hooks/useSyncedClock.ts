import { useEffect, useState } from 'react';

/**
 * Provides a synchronized wall-clock timestamp ticking every `intervalMs`
 * adjusted by `clockOffsetMs` (serverTime - clientTime).
 */
export function useSyncedClock(clockOffsetMs: number, intervalMs = 100): number {
  const [nowMs, setNowMs] = useState<number>(() => Date.now() + clockOffsetMs);

  useEffect(() => {
    setNowMs(Date.now() + clockOffsetMs);
    const id = window.setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, intervalMs);
    return () => clearInterval(id);
  }, [clockOffsetMs, intervalMs]);

  return nowMs;
}
