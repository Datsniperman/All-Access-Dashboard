import type Database from 'better-sqlite3';
import type { IntegrationConfigRecord, Room } from '@all-access/protocol';

interface IntegrationRow {
  id: string;
  provider: string;
  room_id: string | null;
  enabled: number;
  config_json: string;
  updated_at: number;
}

const DEFAULT_INTEGRATIONS: Array<{
  provider: IntegrationConfigRecord['provider'];
  config: Record<string, unknown>;
}> = [
  { provider: 'pco', config: { appId: '', secret: '', serviceTypeId: '', planId: '' } },
  { provider: 'propresenter', config: { host: '127.0.0.1', port: 1025, autoTrack: true } },
  { provider: 'obs', config: { host: '127.0.0.1', port: 4455, password: '' } },
  { provider: 'vmix', config: { host: '127.0.0.1', port: 8088 } },
  { provider: 'qsys', config: { host: '127.0.0.1', port: 1710 } },
  { provider: 'diy_dsp', config: { protocol: 'http', host: '127.0.0.1', port: 8080, payload: '/cue' } },
  { provider: 'companion', config: { host: '127.0.0.1', port: 8000 } },
  { provider: 'osc', config: { listenPort: 9001, targetHost: '127.0.0.1', targetPort: 9000 } },
  { provider: 'smaart', config: { host: '127.0.0.1', port: 26000 } },
  { provider: 'shure', config: { host: '192.168.1.101', port: 2202 } },
  { provider: 'sennheiser', config: { host: '192.168.1.102', port: 45 } },
  { provider: 'resi', config: { encoderId: '', apiKey: '' } },
  { provider: 'youtube', config: { apiKey: '', videoId: '' } },
  { provider: 'facebook', config: { accessToken: '', videoId: '' } },
  { provider: 'prodcom', config: { wsUrl: 'ws://127.0.0.1:8090' } },
  { provider: 'ndi', config: { discoveryGroups: 'Public', defaultSource: 'PGM-OUT' } },
];

export class SettingsStore {
  constructor(private readonly db: Database.Database) {
    this.seedIntegrationsIfEmpty();
  }

  private seedIntegrationsIfEmpty(): void {
    const row = this.db
      .prepare('SELECT COUNT(*) as cnt FROM integration_configs')
      .get() as { cnt: number };
    if (row.cnt > 0) return;

    const now = Date.now();
    const stmt = this.db.prepare(
      `INSERT INTO integration_configs (id, provider, room_id, enabled, config_json, updated_at)
       VALUES (?, ?, NULL, 0, ?, ?)`,
    );
    for (const def of DEFAULT_INTEGRATIONS) {
      stmt.run(`cfg-${def.provider}`, def.provider, JSON.stringify(def.config), now);
    }
  }

  isSetupCompleted(): boolean {
    const row = this.db
      .prepare(`SELECT value FROM app_meta WHERE key = 'setup_completed'`)
      .get() as { value: string } | undefined;
    return row?.value === 'true';
  }

  setSetupCompleted(completed: boolean): boolean {
    this.db
      .prepare(
        `INSERT INTO app_meta (key, value) VALUES ('setup_completed', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(completed ? 'true' : 'false');
    return completed;
  }

  listIntegrations(): IntegrationConfigRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM integration_configs ORDER BY provider ASC')
      .all() as IntegrationRow[];
    return rows.map((r) => ({
      id: r.id,
      provider: r.provider as IntegrationConfigRecord['provider'],
      roomId: r.room_id,
      enabled: r.enabled === 1,
      config: JSON.parse(r.config_json) as Record<string, unknown>,
      updatedAt: r.updated_at,
    }));
  }

  upsertIntegration(input: {
    provider: IntegrationConfigRecord['provider'];
    roomId?: string | null;
    enabled: boolean;
    config: Record<string, unknown>;
  }): IntegrationConfigRecord[] {
    const id = `cfg-${input.provider}`;
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO integration_configs (id, provider, room_id, enabled, config_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           room_id = excluded.room_id,
           enabled = excluded.enabled,
           config_json = excluded.config_json,
           updated_at = excluded.updated_at`,
      )
      .run(
        id,
        input.provider,
        input.roomId ?? null,
        input.enabled ? 1 : 0,
        JSON.stringify(input.config),
        now,
      );
    return this.listIntegrations();
  }

  upsertRoom(input: {
    id?: string;
    name: string;
    campus: string;
    color: string;
  }): Room {
    const now = Date.now();
    const id =
      input.id?.trim() ||
      input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') ||
      `room-${now}`;

    const exists = this.db.prepare('SELECT id FROM rooms WHERE id = ?').get(id) as
      | { id: string }
      | undefined;

    if (exists) {
      this.db
        .prepare('UPDATE rooms SET name = ?, campus = ?, color = ? WHERE id = ?')
        .run(input.name, input.campus, input.color, id);
    } else {
      const maxRow = this.db
        .prepare('SELECT COALESCE(MAX(sort_order), -1) as maxOrder FROM rooms')
        .get() as { maxOrder: number };
      this.db
        .prepare(
          'INSERT INTO rooms (id, name, campus, color, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(id, input.name, input.campus, input.color, maxRow.maxOrder + 1, now);

      this.db
        .prepare(
          `INSERT INTO timer_states (
            room_id, active_item_id, status, started_at_ms, accumulated_ms,
            planned_duration_ms, cumulative_drift_ms, target_end_epoch_ms,
            warn_threshold_sec, critical_threshold_sec, updated_at_ms
          ) VALUES (?, NULL, 'idle', NULL, 0, 300000, 0, NULL, 60, 15, ?)`,
        )
        .run(id, now);
    }

    return {
      id,
      name: input.name,
      campus: input.campus,
      color: input.color,
      sortOrder: 0,
      createdAt: now,
    };
  }

  deleteRoom(roomId: string): void {
    const countRow = this.db.prepare('SELECT COUNT(*) as cnt FROM rooms').get() as {
      cnt: number;
    };
    if (countRow.cnt <= 1) {
      throw new Error('At least one room must remain configured');
    }
    this.db.prepare('DELETE FROM rooms WHERE id = ?').run(roomId);
  }
}
