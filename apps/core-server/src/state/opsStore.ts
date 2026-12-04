import type Database from 'better-sqlite3';
import type {
  AuditLogEntry,
  ChecklistDepartment,
  ChecklistItem,
  OperatorRole,
  ProductionNote,
  Room,
} from '@all-access/protocol';

interface ChecklistRow {
  id: string;
  room_id: string;
  department: string;
  label: string;
  completed: number;
  completed_by: string | null;
  completed_at: number | null;
  sort_order: number;
}

interface NoteRow {
  id: string;
  room_id: string;
  cue_title: string | null;
  category: string;
  severity: string;
  text: string;
  author: string;
  created_at: number;
}

interface AuditRow {
  id: string;
  actor_username: string;
  actor_role: string;
  action: string;
  target: string;
  details: string;
  ts: number;
}

const DEFAULT_CHECKLIST_TEMPLATES: Array<{
  department: ChecklistDepartment;
  label: string;
}> = [
  { department: 'audio', label: 'FOH Dante / ASIO clock & SPL mic calibration verified' },
  { department: 'audio', label: 'Wireless RF scan clean & fresh batteries in packs' },
  { department: 'video', label: 'ProPresenter stage display & NDI feeds active' },
  { department: 'video', label: 'Confidence timers synced with Run of Show cues' },
  { department: 'broadcast', label: 'OBS / Resi encoder test frame & loudness target checked' },
  { department: 'lighting', label: 'Haze, house light presets & stage cues tested' },
  { department: 'stage', label: 'Band IEM mixes line-checked & headset comms active' },
];

/**
 * Persists pre-service checklists, live production shift notes, and security/admin audit trails.
 */
export class OpsStore {
  constructor(private readonly db: Database.Database) {
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS service_checklists (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        department TEXT NOT NULL,
        label TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        completed_by TEXT,
        completed_at INTEGER,
        sort_order INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS production_notes (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        cue_title TEXT,
        category TEXT NOT NULL,
        severity TEXT NOT NULL,
        text TEXT NOT NULL,
        author TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_log (
        id TEXT PRIMARY KEY,
        actor_username TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        action TEXT NOT NULL,
        target TEXT NOT NULL,
        details TEXT NOT NULL,
        ts INTEGER NOT NULL
      );
    `);

    const noteCount = (
      this.db.prepare('SELECT COUNT(*) as cnt FROM production_notes').get() as { cnt: number }
    ).cnt;
    if (noteCount === 0) {
      this.db
        .prepare(
          `INSERT INTO production_notes (id, room_id, cue_title, category, severity, text, author, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          'note-seed-1',
          'main-auditorium',
          'Warm-up & Soundcheck',
          'rf',
          'info',
          'BGV Handheld 2 spare battery staged at stage-left rack.',
          'Production Lead',
          Date.now() - 120_000,
        );
    }
  }

  private ensureRoomSeeded(roomId: string): void {
    const cnt = (
      this.db
        .prepare('SELECT COUNT(*) as cnt FROM service_checklists WHERE room_id = ?')
        .get(roomId) as { cnt: number }
    ).cnt;
    if (cnt > 0) return;

    const stmt = this.db.prepare(
      `INSERT INTO service_checklists (id, room_id, department, label, completed, completed_by, completed_at, sort_order)
       VALUES (?, ?, ?, ?, 0, NULL, NULL, ?)`,
    );
    DEFAULT_CHECKLIST_TEMPLATES.forEach((tpl, idx) => {
      stmt.run(`chk-${roomId}-${idx + 1}`, roomId, tpl.department, tpl.label, idx);
    });
  }

  listChecklist(roomId: string): ChecklistItem[] {
    this.ensureRoomSeeded(roomId);
    const rows = this.db
      .prepare('SELECT * FROM service_checklists WHERE room_id = ? ORDER BY sort_order ASC')
      .all(roomId) as ChecklistRow[];
    return rows.map((r) => ({
      id: r.id,
      roomId: r.room_id,
      department: r.department as ChecklistDepartment,
      label: r.label,
      completed: r.completed === 1,
      completedBy: r.completed_by,
      completedAt: r.completed_at,
      sortOrder: r.sort_order,
    }));
  }

  getAllChecklistsByRoom(rooms: Room[]): Record<string, ChecklistItem[]> {
    const out: Record<string, ChecklistItem[]> = {};
    for (const room of rooms) {
      out[room.id] = this.listChecklist(room.id);
    }
    return out;
  }

  toggleChecklistItem(
    roomId: string,
    itemId: string,
    completed: boolean,
    actorName: string,
  ): ChecklistItem[] {
    this.ensureRoomSeeded(roomId);
    const now = Date.now();
    this.db
      .prepare(
        `UPDATE service_checklists
         SET completed = ?, completed_by = ?, completed_at = ?
         WHERE id = ? AND room_id = ?`,
      )
      .run(completed ? 1 : 0, completed ? actorName : null, completed ? now : null, itemId, roomId);
    return this.listChecklist(roomId);
  }

  upsertChecklistItem(
    roomId: string,
    input: { id?: string; department: ChecklistDepartment; label: string },
  ): ChecklistItem[] {
    this.ensureRoomSeeded(roomId);
    const label = input.label.trim();
    if (!label) return this.listChecklist(roomId);

    if (input.id) {
      this.db
        .prepare('UPDATE service_checklists SET department = ?, label = ? WHERE id = ? AND room_id = ?')
        .run(input.department, label, input.id, roomId);
    } else {
      const maxOrder = (
        this.db
          .prepare('SELECT COALESCE(MAX(sort_order), -1) as m FROM service_checklists WHERE room_id = ?')
          .get(roomId) as { m: number }
      ).m;
      const id = `chk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      this.db
        .prepare(
          `INSERT INTO service_checklists (id, room_id, department, label, completed, completed_by, completed_at, sort_order)
           VALUES (?, ?, ?, ?, 0, NULL, NULL, ?)`,
        )
        .run(id, roomId, input.department, label, maxOrder + 1);
    }
    return this.listChecklist(roomId);
  }

  deleteChecklistItem(roomId: string, itemId: string): ChecklistItem[] {
    this.db
      .prepare('DELETE FROM service_checklists WHERE id = ? AND room_id = ?')
      .run(itemId, roomId);
    return this.listChecklist(roomId);
  }

  resetChecklist(roomId: string): ChecklistItem[] {
    this.ensureRoomSeeded(roomId);
    this.db
      .prepare(
        'UPDATE service_checklists SET completed = 0, completed_by = NULL, completed_at = NULL WHERE room_id = ?',
      )
      .run(roomId);
    return this.listChecklist(roomId);
  }

  listNotes(limit = 60): ProductionNote[] {
    const rows = this.db
      .prepare('SELECT * FROM production_notes ORDER BY created_at DESC LIMIT ?')
      .all(limit) as NoteRow[];
    return rows.map((r) => ({
      id: r.id,
      roomId: r.room_id,
      cueTitle: r.cue_title,
      category: r.category as ProductionNote['category'],
      severity: r.severity as ProductionNote['severity'],
      text: r.text,
      author: r.author,
      createdAt: r.created_at,
    }));
  }

  addNote(input: {
    roomId: string;
    cueTitle?: string | null;
    category: ProductionNote['category'];
    severity: ProductionNote['severity'];
    text: string;
    author: string;
  }): ProductionNote[] {
    const text = input.text.trim();
    if (!text) return this.listNotes();
    const id = `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    this.db
      .prepare(
        `INSERT INTO production_notes (id, room_id, cue_title, category, severity, text, author, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.roomId,
        input.cueTitle ?? null,
        input.category,
        input.severity,
        text,
        input.author,
        Date.now(),
      );
    return this.listNotes();
  }

  updateNoteSeverity(id: string, severity: ProductionNote['severity']): ProductionNote[] {
    this.db.prepare('UPDATE production_notes SET severity = ? WHERE id = ?').run(severity, id);
    return this.listNotes();
  }

  deleteNote(id: string): ProductionNote[] {
    this.db.prepare('DELETE FROM production_notes WHERE id = ?').run(id);
    return this.listNotes();
  }

  listAudit(limit = 100): AuditLogEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM audit_log ORDER BY ts DESC LIMIT ?')
      .all(limit) as AuditRow[];
    return rows.map((r) => ({
      id: r.id,
      actorUsername: r.actor_username,
      actorRole: r.actor_role as OperatorRole | 'guest',
      action: r.action,
      target: r.target,
      details: r.details,
      ts: r.ts,
    }));
  }

  recordAudit(entry: {
    actorUsername: string;
    actorRole: OperatorRole | 'guest';
    action: string;
    target: string;
    details: string;
  }): AuditLogEntry[] {
    const id = `aud-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.db
      .prepare(
        `INSERT INTO audit_log (id, actor_username, actor_role, action, target, details, ts)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        entry.actorUsername,
        entry.actorRole,
        entry.action,
        entry.target,
        entry.details,
        Date.now(),
      );
    return this.listAudit();
  }

  clearAudit(): AuditLogEntry[] {
    this.db.prepare('DELETE FROM audit_log').run();
    return [];
  }
}
