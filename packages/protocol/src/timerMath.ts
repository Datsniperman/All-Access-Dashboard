import type { RoomTimerState, TimerAlertLevel } from './types.js';

export interface ComputedTimerMetrics {
  elapsedMs: number;
  remainingMs: number;
  isOvertime: boolean;
  /**
   * Real-time cumulative service drift including the active item's current overrun:
   * positive = over schedule (+), negative = under schedule (-).
   */
  liveDriftMs: number;
  alertLevel: TimerAlertLevel;
  progressRatio: number;
}

/**
 * Computes frame-accurate elapsed, remaining, and live Over/Under drift
 * using a monotonic server-anchored timestamp without relying on client ticks.
 */
export function computeTimerMetrics(
  timer: RoomTimerState,
  nowMs: number = Date.now(),
): ComputedTimerMetrics {
  const activeRunMs =
    timer.status === 'running' && timer.startedAtMs !== null
      ? Math.max(0, nowMs - timer.startedAtMs)
      : 0;

  const elapsedMs = Math.max(0, timer.accumulatedMs + activeRunMs);
  const remainingMs = timer.plannedDurationMs - elapsedMs;
  const isOvertime = remainingMs < 0;

  const currentItemOverrunMs = isOvertime ? Math.abs(remainingMs) : 0;
  const liveDriftMs = timer.cumulativeDriftMs + currentItemOverrunMs;

  const remainingSec = remainingMs / 1000;
  let alertLevel: TimerAlertLevel = 'normal';
  if (isOvertime) {
    alertLevel = 'overtime';
  } else if (remainingSec <= timer.criticalThresholdSec) {
    alertLevel = 'critical';
  } else if (remainingSec <= timer.warnThresholdSec) {
    alertLevel = 'warning';
  }

  const progressRatio =
    timer.plannedDurationMs > 0
      ? Math.min(1, Math.max(0, elapsedMs / timer.plannedDurationMs))
      : 0;

  return {
    elapsedMs,
    remainingMs,
    isOvertime,
    liveDriftMs,
    alertLevel,
    progressRatio,
  };
}

/** Formats milliseconds into MM:SS or H:MM:SS (always non-negative magnitude, optional leading minus). */
export function formatClockMs(ms: number): string {
  const negative = ms < 0;
  const totalSeconds = negative
    ? Math.ceil(Math.abs(ms) / 1000)
    : Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  const core = hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
  return negative ? `-${core}` : core;
}

/** Formats elapsed count-up time using floor seconds so 00:00 ticks cleanly on whole seconds. */
export function formatElapsedMs(ms: number): string {
  const totalSeconds = Math.floor(Math.max(0, ms) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Formats signed service drift (`+02:15`, `-01:00`, `00:00`). */
export function formatSignedDriftMs(ms: number): string {
  const absSec = Math.round(Math.abs(ms) / 1000);
  if (absSec === 0) return '00:00';
  const sign = ms > 0 ? '+' : '-';
  const hours = Math.floor(absSec / 3600);
  const minutes = Math.floor((absSec % 3600) / 60);
  const seconds = absSec % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return hours > 0 ? `${sign}${hours}:${mm}:${ss}` : `${sign}${mm}:${ss}`;
}
