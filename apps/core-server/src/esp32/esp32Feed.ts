import {
  computeTimerMetrics,
  type Esp32TelemetryFrame,
  type RoomTimerState,
  type ServiceItem,
} from '@all-access/protocol';

export function buildEsp32Frame(
  roomId: string,
  timer: RoomTimerState | undefined,
  items: ServiceItem[],
  programActive: boolean,
  nowMs: number = Date.now(),
): Esp32TelemetryFrame {
  if (!timer) {
    return {
      roomId,
      remainingSec: 0,
      driftSec: 0,
      alert: 'normal',
      activeTitle: 'Idle',
      songKey: null,
      bpm: null,
      tally: 'idle',
    };
  }

  const metrics = computeTimerMetrics(timer, nowMs);
  const activeItem = items.find((i) => i.id === timer.activeItemId);

  return {
    roomId,
    remainingSec: Math.round(metrics.remainingMs / 1000),
    driftSec: Math.round(metrics.liveDriftMs / 1000),
    alert: metrics.alertLevel,
    activeTitle: activeItem?.title ?? 'Idle',
    songKey: activeItem?.songKey ?? null,
    bpm: activeItem?.bpm ?? null,
    tally: programActive ? 'program' : timer.status === 'running' ? 'preview' : 'idle',
  };
}
