import type Database from 'better-sqlite3';
import type { DashboardPreset, WidgetInstance } from '@all-access/protocol';

interface PresetRow {
  id: string;
  name: string;
  role: string;
  description: string;
  is_locked: number;
  is_default: number;
  room_scope: string;
  owner_id?: string | null;
  owner_name?: string | null;
  layout_json: string;
  created_at: number;
  updated_at: number;
}

function mapPresetRow(r: PresetRow): DashboardPreset {
  return {
    id: r.id,
    name: r.name,
    role: r.role,
    description: r.description,
    isLocked: r.is_locked === 1,
    isDefault: r.is_default === 1,
    roomScope: r.room_scope as DashboardPreset['roomScope'],
    ownerId: r.owner_id ?? null,
    ownerName: r.owner_name ?? null,
    widgets: JSON.parse(r.layout_json) as WidgetInstance[],
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export class PresetStore {
  constructor(private readonly db: Database.Database) {
    const cols = this.db.prepare(`PRAGMA table_info(presets)`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === 'owner_id')) {
      this.db.exec(`ALTER TABLE presets ADD COLUMN owner_id TEXT;`);
    }
    if (!cols.some((c) => c.name === 'owner_name')) {
      this.db.exec(`ALTER TABLE presets ADD COLUMN owner_name TEXT;`);
    }
  }

  getPresetById(presetId: string): DashboardPreset | null {
    const row = this.db.prepare('SELECT * FROM presets WHERE id = ?').get(presetId) as
      | PresetRow
      | undefined;
    return row ? mapPresetRow(row) : null;
  }

  listPresets(): DashboardPreset[] {
    const rows = this.db
      .prepare('SELECT * FROM presets ORDER BY is_default DESC, created_at ASC')
      .all() as PresetRow[];

    return rows.map((r) => mapPresetRow(r));
  }

  getActivePresetId(): string {
    const row = this.db
      .prepare(`SELECT value FROM app_meta WHERE key = 'active_preset_id'`)
      .get() as { value: string } | undefined;
    if (row) return row.value;
    const all = this.listPresets();
    return all[0]?.id ?? 'preset-foh-audio';
  }

  activatePreset(presetId: string): string {
    const exists = this.db
      .prepare('SELECT id FROM presets WHERE id = ?')
      .get(presetId) as { id: string } | undefined;
    if (!exists) {
      throw new Error(`Preset not found: ${presetId}`);
    }
    this.db
      .prepare(
        `INSERT INTO app_meta (key, value) VALUES ('active_preset_id', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(presetId);
    return presetId;
  }

  saveLayout(presetId: string, widgets: WidgetInstance[]): DashboardPreset[] {
    const row = this.db
      .prepare('SELECT is_locked FROM presets WHERE id = ?')
      .get(presetId) as { is_locked: number } | undefined;
    if (!row) {
      throw new Error(`Preset not found: ${presetId}`);
    }
    if (row.is_locked === 1) {
      throw new Error('Preset is locked; unlock before editing layout');
    }

    this.db
      .prepare('UPDATE presets SET layout_json = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(widgets), Date.now(), presetId);
    return this.listPresets();
  }

  toggleLock(presetId: string, isLocked: boolean): DashboardPreset[] {
    const info = this.db
      .prepare('UPDATE presets SET is_locked = ?, updated_at = ? WHERE id = ?')
      .run(isLocked ? 1 : 0, Date.now(), presetId);
    if (info.changes === 0) {
      throw new Error(`Preset not found: ${presetId}`);
    }
    return this.listPresets();
  }

  createOrImportPreset(input: {
    id?: string;
    name: string;
    role: string;
    description: string;
    roomScope?: 'single' | 'all';
    ownerId?: string | null;
    ownerName?: string | null;
    widgets: WidgetInstance[];
  }): DashboardPreset {
    const now = Date.now();
    const id =
      input.id && !this.db.prepare('SELECT id FROM presets WHERE id = ?').get(input.id)
        ? input.id
        : `preset-${now}-${Math.random().toString(36).slice(2, 7)}`;

    const preset: DashboardPreset = {
      id,
      name: input.name,
      role: input.role,
      description: input.description,
      isLocked: false,
      isDefault: false,
      roomScope: input.roomScope ?? 'single',
      ownerId: input.ownerId ?? null,
      ownerName: input.ownerName ?? null,
      widgets: input.widgets,
      createdAt: now,
      updatedAt: now,
    };

    this.db
      .prepare(
        `INSERT INTO presets (
          id, name, role, description, is_locked, is_default,
          room_scope, owner_id, owner_name, layout_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        preset.id,
        preset.name,
        preset.role,
        preset.description,
        preset.roomScope,
        preset.ownerId ?? null,
        preset.ownerName ?? null,
        JSON.stringify(preset.widgets),
        preset.createdAt,
        preset.updatedAt,
      );

    return preset;
  }

  updatePresetMeta(
    presetId: string,
    patch: { name?: string; description?: string; widgets?: WidgetInstance[] },
  ): DashboardPreset[] {
    const row = this.db.prepare('SELECT * FROM presets WHERE id = ?').get(presetId) as
      | PresetRow
      | undefined;
    if (!row) throw new Error(`Preset not found: ${presetId}`);
    if (patch.widgets && row.is_locked === 1) {
      throw new Error('Preset is locked; unlock before editing layout');
    }
    const nextName = patch.name?.trim() ? patch.name.trim() : row.name;
    const nextDesc = patch.description !== undefined ? patch.description : row.description;
    const nextLayout = patch.widgets ? JSON.stringify(patch.widgets) : row.layout_json;
    this.db
      .prepare('UPDATE presets SET name = ?, description = ?, layout_json = ?, updated_at = ? WHERE id = ?')
      .run(nextName, nextDesc, nextLayout, Date.now(), presetId);
    return this.listPresets();
  }

  deletePreset(presetId: string): DashboardPreset[] {
    const row = this.db
      .prepare('SELECT is_default FROM presets WHERE id = ?')
      .get(presetId) as { is_default: number } | undefined;
    if (!row) throw new Error(`Preset not found: ${presetId}`);
    if (row.is_default === 1) throw new Error('Cannot delete default preset');

    this.db.prepare('DELETE FROM presets WHERE id = ?').run(presetId);
    try {
      this.db
        .prepare('UPDATE operators SET default_preset_id = NULL WHERE default_preset_id = ?')
        .run(presetId);
    } catch {
      // operators table may not exist in minimal unit test DBs
    }
    if (this.getActivePresetId() === presetId) {
      const remaining = this.listPresets();
      if (remaining[0]) this.activatePreset(remaining[0].id);
    }
    return this.listPresets();
  }
}
