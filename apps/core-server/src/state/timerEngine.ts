import type Database from 'better-sqlite3';
import {
  computeTimerMetrics,
  type Room,
  type RoomTimerState,
  type ServiceItem,
  type TimerAction,
} from '@all-access/protocol';

interface TimerRow {
  room_id: string;
  active_item_id: string | null;
  status: string;
  started_at_ms: number | null;
  accumulated_ms: number;
  planned_duration_ms: number;
  cumulative_drift_ms: number;
  target_end_epoch_ms: number | null;
  warn_threshold_sec: number;
  critical_threshold_sec: number;
  updated_at_ms: number;
}

interface ServiceItemRow {
  id: string;
  room_id: string;
  sort_order: number;
  title: string;
  item_type: string;
  planned_duration_sec: number;
  actual_duration_sec: number | null;
  song_key: string | null;
  bpm: number | null;
  arrangement: string | null;
  notes: string | null;
  pco_item_id: string | null;
  propresenter_cue: string | null;
}

interface RoomRow {
  id: string;
  name: string;
  campus: string;
  color: string;
  sort_order: number;
  created_at: number;
}

export class TimerEngine {
  constructor(private readonly db: Database.Database) {}

  getRooms(): Room[] {
    const rows = this.db
      .prepare('SELECT * FROM rooms ORDER BY sort_order ASC')
      .all() as RoomRow[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      campus: r.campus,
      color: r.color,
      sortOrder: r.sort_order,
      createdAt: r.created_at,
    }));
  }

  getServiceItems(roomId: string): ServiceItem[] {
    const rows = this.db
      .prepare('SELECT * FROM service_items WHERE room_id = ? ORDER BY sort_order ASC')
      .all(roomId) as ServiceItemRow[];
    return rows.map((r) => ({
      id: r.id,
      roomId: r.room_id,
      sortOrder: r.sort_order,
      title: r.title,
      itemType: r.item_type as ServiceItem['itemType'],
      plannedDurationSec: r.planned_duration_sec,
      actualDurationSec: r.actual_duration_sec,
      songKey: r.song_key,
      bpm: r.bpm,
      arrangement: r.arrangement,
      notes: r.notes,
      pcoItemId: r.pco_item_id,
      propresenterCue: r.propresenter_cue,
    }));
  }

  getAllServiceItemsByRoom(): Record<string, ServiceItem[]> {
    const rooms = this.getRooms();
    const out: Record<string, ServiceItem[]> = {};
    for (const room of rooms) {
      out[room.id] = this.getServiceItems(room.id);
    }
    return out;
  }

  getTimerState(roomId: string): RoomTimerState | null {
    const row = this.db
      .prepare('SELECT * FROM timer_states WHERE room_id = ?')
      .get(roomId) as TimerRow | undefined;
    if (!row) return null;
    return {
      roomId: row.room_id,
      activeItemId: row.active_item_id,
      status: row.status as RoomTimerState['status'],
      startedAtMs: row.started_at_ms,
      accumulatedMs: row.accumulated_ms,
      plannedDurationMs: row.planned_duration_ms,
      cumulativeDriftMs: row.cumulative_drift_ms,
      targetEndEpochMs: row.target_end_epoch_ms,
      warnThresholdSec: row.warn_threshold_sec,
      criticalThresholdSec: row.critical_threshold_sec,
      updatedAtMs: row.updated_at_ms,
    };
  }

  getAllTimersByRoom(): Record<string, RoomTimerState> {
    const rows = this.db.prepare('SELECT * FROM timer_states').all() as TimerRow[];
    const out: Record<string, RoomTimerState> = {};
    for (const row of rows) {
      out[row.room_id] = {
        roomId: row.room_id,
        activeItemId: row.active_item_id,
        status: row.status as RoomTimerState['status'],
        startedAtMs: row.started_at_ms,
        accumulatedMs: row.accumulated_ms,
        plannedDurationMs: row.planned_duration_ms,
        cumulativeDriftMs: row.cumulative_drift_ms,
        targetEndEpochMs: row.target_end_epoch_ms,
        warnThresholdSec: row.warn_threshold_sec,
        criticalThresholdSec: row.critical_threshold_sec,
        updatedAtMs: row.updated_at_ms,
      };
    }
    return out;
  }

  applyCommand(
    roomId: string,
    action: TimerAction,
    nowMs: number = Date.now(),
  ): { timer: RoomTimerState; itemsChanged: boolean } {
    const current = this.getTimerState(roomId);
    if (!current) {
      throw new Error(`Unknown roomId: ${roomId}`);
    }

    const items = this.getServiceItems(roomId);
    let next: RoomTimerState = { ...current, updatedAtMs: nowMs };
    let itemsChanged = false;

    switch (action.action) {
      case 'start': {
        if (current.status !== 'running') {
          next.status = 'running';
          next.startedAtMs = nowMs;
        }
        break;
      }

      case 'pause': {
        if (current.status === 'running') {
          const metrics = computeTimerMetrics(current, nowMs);
          next.status = 'paused';
          next.accumulatedMs = metrics.elapsedMs;
          next.startedAtMs = null;
        }
        break;
      }

      case 'reset': {
        const activeItem = items.find((i) => i.id === current.activeItemId);
        next.status = 'idle';
        next.startedAtMs = null;
        next.accumulatedMs = 0;
        if (activeItem) {
          next.plannedDurationMs = activeItem.plannedDurationSec * 1000;
        }
        break;
      }

      case 'adjust_ms': {
        next.plannedDurationMs = Math.max(0, current.plannedDurationMs + action.deltaMs);
        break;
      }

      case 'set_duration': {
        next.plannedDurationMs = Math.max(5_000, Math.round(action.durationMs));
        next.accumulatedMs = 0;
        next.startedAtMs = current.status === 'running' ? nowMs : null;
        break;
      }

      case 'update_thresholds': {
        next.warnThresholdSec = Math.max(0, Math.round(action.warnThresholdSec));
        next.criticalThresholdSec = Math.max(0, Math.round(action.criticalThresholdSec));
        break;
      }

      case 'next_item':
      case 'prev_item':
      case 'jump_to_item': {
        if (items.length === 0) break;
        const currentIndex = items.findIndex((i) => i.id === current.activeItemId);
        let targetIndex = currentIndex >= 0 ? currentIndex : 0;

        if (action.action === 'next_item') {
          targetIndex = Math.min(items.length - 1, currentIndex + 1);
        } else if (action.action === 'prev_item') {
          targetIndex = Math.max(0, currentIndex - 1);
        } else {
          const found = items.findIndex((i) => i.id === action.itemId);
          if (found === -1) {
            throw new Error(`Unknown service item: ${action.itemId}`);
          }
          targetIndex = found;
        }

        if (targetIndex === currentIndex && action.action !== 'jump_to_item') {
          break;
        }

        // Record actual elapsed & update cumulative service drift when advancing forward
        if (current.activeItemId && currentIndex >= 0 && targetIndex > currentIndex) {
          const metrics = computeTimerMetrics(current, nowMs);
          if (metrics.elapsedMs > 0 || current.status !== 'idle') {
            const itemDeltaMs = metrics.elapsedMs - current.plannedDurationMs;
            next.cumulativeDriftMs = current.cumulativeDriftMs + itemDeltaMs;
            this.db
              .prepare('UPDATE service_items SET actual_duration_sec = ? WHERE id = ?')
              .run(Math.round(metrics.elapsedMs / 1000), current.activeItemId);
            itemsChanged = true;
          }
        }

        const targetItem = items[targetIndex];
        next.activeItemId = targetItem.id;
        next.plannedDurationMs = targetItem.plannedDurationSec * 1000;
        next.accumulatedMs = 0;
        if (current.status === 'running') {
          next.startedAtMs = nowMs;
        } else {
          next.startedAtMs = null;
          next.status = 'idle';
        }
        break;
      }
    }

    this.saveTimerState(next);
    return { timer: next, itemsChanged };
  }

  private saveTimerState(t: RoomTimerState): void {
    this.db
      .prepare(
        `UPDATE timer_states SET
          active_item_id = @activeItemId,
          status = @status,
          started_at_ms = @startedAtMs,
          accumulated_ms = @accumulatedMs,
          planned_duration_ms = @plannedDurationMs,
          cumulative_drift_ms = @cumulativeDriftMs,
          target_end_epoch_ms = @targetEndEpochMs,
          warn_threshold_sec = @warnThresholdSec,
          critical_threshold_sec = @criticalThresholdSec,
          updated_at_ms = @updatedAtMs
        WHERE room_id = @roomId`,
      )
      .run(t);
  }

  upsertServiceItem(
    roomId: string,
    input: Partial<ServiceItem> & { title: string; plannedDurationSec: number },
  ): ServiceItem[] {
    const existingItems = this.getServiceItems(roomId);
    const id = input.id?.trim() || `${roomId}-item-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const existing = existingItems.find((i) => i.id === id);

    const record: ServiceItem = {
      id,
      roomId,
      sortOrder: input.sortOrder ?? existing?.sortOrder ?? existingItems.length,
      title: input.title.trim(),
      itemType: input.itemType ?? existing?.itemType ?? 'element',
      plannedDurationSec: Math.max(5, Math.round(input.plannedDurationSec)),
      actualDurationSec: existing?.actualDurationSec ?? null,
      songKey: input.songKey !== undefined ? input.songKey : (existing?.songKey ?? null),
      bpm: input.bpm !== undefined ? input.bpm : (existing?.bpm ?? null),
      arrangement: input.arrangement !== undefined ? input.arrangement : (existing?.arrangement ?? null),
      notes: input.notes !== undefined ? input.notes : (existing?.notes ?? null),
      pcoItemId: existing?.pcoItemId ?? null,
      propresenterCue:
        input.propresenterCue !== undefined ? input.propresenterCue : (existing?.propresenterCue ?? input.title.trim()),
    };

    this.db
      .prepare(
        `INSERT INTO service_items (
          id, room_id, sort_order, title, item_type, planned_duration_sec,
          actual_duration_sec, song_key, bpm, arrangement, notes, pco_item_id, propresenter_cue
        ) VALUES (
          @id, @roomId, @sortOrder, @title, @itemType, @plannedDurationSec,
          @actualDurationSec, @songKey, @bpm, @arrangement, @notes, @pcoItemId, @propresenterCue
        )
        ON CONFLICT(id) DO UPDATE SET
          sort_order = excluded.sort_order,
          title = excluded.title,
          item_type = excluded.item_type,
          planned_duration_sec = excluded.planned_duration_sec,
          song_key = excluded.song_key,
          bpm = excluded.bpm,
          arrangement = excluded.arrangement,
          notes = excluded.notes,
          propresenter_cue = excluded.propresenter_cue`,
      )
      .run(record);

    const timer = this.getTimerState(roomId);
    if (timer && (!timer.activeItemId || timer.activeItemId === record.id)) {
      timer.activeItemId = record.id;
      timer.plannedDurationMs = record.plannedDurationSec * 1000;
      timer.updatedAtMs = Date.now();
      this.saveTimerState(timer);
    }

    return this.getServiceItems(roomId);
  }

  deleteServiceItem(roomId: string, itemId: string): ServiceItem[] {
    this.db.prepare('DELETE FROM service_items WHERE room_id = ? AND id = ?').run(roomId, itemId);
    const remaining = this.getServiceItems(roomId);
    remaining.forEach((item, idx) => {
      this.db.prepare('UPDATE service_items SET sort_order = ? WHERE id = ?').run(idx, item.id);
    });
    const timer = this.getTimerState(roomId);
    if (timer && timer.activeItemId === itemId) {
      const nextActive = remaining[0] ?? null;
      timer.activeItemId = nextActive?.id ?? null;
      timer.plannedDurationMs = nextActive ? nextActive.plannedDurationSec * 1000 : 0;
      timer.accumulatedMs = 0;
      timer.startedAtMs = null;
      timer.status = 'idle';
      timer.updatedAtMs = Date.now();
      this.saveTimerState(timer);
    }
    return this.getServiceItems(roomId);
  }

  reorderServiceItems(roomId: string, orderedIds: string[]): ServiceItem[] {
    const stmt = this.db.prepare(
      'UPDATE service_items SET sort_order = ? WHERE room_id = ? AND id = ?',
    );
    const tx = this.db.transaction(() => {
      orderedIds.forEach((id, idx) => stmt.run(idx, roomId, id));
    });
    tx();
    return this.getServiceItems(roomId);
  }
}
