import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTimerMetrics,
  formatClockMs,
  formatElapsedMs,
  formatSignedDriftMs,
  type RoomTimerState,
} from '../src/index.js';

function makeTimer(overrides: Partial<RoomTimerState> = {}): RoomTimerState {
  return {
    roomId: 'main-auditorium',
    activeItemId: 'item-1',
    status: 'idle',
    startedAtMs: null,
    accumulatedMs: 0,
    plannedDurationMs: 300_000, // 5:00
    cumulativeDriftMs: 0,
    targetEndEpochMs: null,
    warnThresholdSec: 60,
    criticalThresholdSec: 15,
    updatedAtMs: 1_000_000,
    ...overrides,
  };
}

test('computeTimerMetrics calculates normal, warning, critical, and overtime states', () => {
  const base = makeTimer({
    status: 'running',
    startedAtMs: 1_000_000,
    accumulatedMs: 0,
    plannedDurationMs: 120_000,
    warnThresholdSec: 60,
    criticalThresholdSec: 15,
  });

  // 30s elapsed -> 90s remaining (normal)
  let m = computeTimerMetrics(base, 1_030_000);
  assert.equal(m.elapsedMs, 30_000);
  assert.equal(m.remainingMs, 90_000);
  assert.equal(m.alertLevel, 'normal');
  assert.equal(m.isOvertime, false);

  // 70s elapsed -> 50s remaining (warning)
  m = computeTimerMetrics(base, 1_070_000);
  assert.equal(m.remainingMs, 50_000);
  assert.equal(m.alertLevel, 'warning');

  // 110s elapsed -> 10s remaining (critical)
  m = computeTimerMetrics(base, 1_110_000);
  assert.equal(m.remainingMs, 10_000);
  assert.equal(m.alertLevel, 'critical');

  // 135s elapsed -> -15s remaining (overtime + live drift increases)
  m = computeTimerMetrics({ ...base, cumulativeDriftMs: 10_000 }, 1_135_000);
  assert.equal(m.remainingMs, -15_000);
  assert.equal(m.isOvertime, true);
  assert.equal(m.alertLevel, 'overtime');
  assert.equal(m.liveDriftMs, 25_000);
});

test('time formatters produce exact tabular strings', () => {
  assert.equal(formatClockMs(300_000), '05:00');
  assert.equal(formatClockMs(-15_000), '-00:15');
  assert.equal(formatClockMs(3_665_000), '1:01:05');
  assert.equal(formatElapsedMs(65_900), '01:05');
  assert.equal(formatSignedDriftMs(135_000), '+02:15');
  assert.equal(formatSignedDriftMs(-60_000), '-01:00');
  assert.equal(formatSignedDriftMs(0), '00:00');
});
