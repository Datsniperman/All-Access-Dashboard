import crypto from 'node:crypto';
import type Database from 'better-sqlite3';
import type {
  OperatorAccount,
  OperatorRole,
  OrganizationScale,
  OrganizationSettings,
} from '@all-access/protocol';

interface OperatorRow {
  id: string;
  username: string;
  display_name: string;
  role: string;
  campus_scope: string;
  pin_hash: string;
  created_at: number;
  last_login_at: number | null;
}

interface SessionRow {
  token: string;
  operator_id: string;
  expires_at: number;
}

function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPin(pin: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(pin, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export class AuthStore {
  constructor(private readonly db: Database.Database) {
    this.initSchema();
    this.seedDefaultsIfEmpty();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS operators (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL,
        campus_scope TEXT NOT NULL DEFAULT 'all',
        pin_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        last_login_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS operator_sessions (
        token TEXT PRIMARY KEY,
        operator_id TEXT NOT NULL REFERENCES operators(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
      );
    `);
  }

  private seedDefaultsIfEmpty(): void {
    const cnt = (
      this.db.prepare('SELECT COUNT(*) as cnt FROM operators').get() as { cnt: number }
    ).cnt;
    if (cnt === 0) {
      const now = Date.now();
      const stmt = this.db.prepare(
        `INSERT INTO operators (id, username, display_name, role, campus_scope, pin_hash, created_at, last_login_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
      );
      stmt.run('op-admin', 'admin', 'Production Lead', 'admin', 'all', hashPin('1234'), now);
      stmt.run('op-foh', 'foh', 'FOH Engineer', 'audio', 'all', hashPin('2222'), now);
      stmt.run('op-td', 'td', 'Show Caller / TD', 'operator', 'all', hashPin('3333'), now);
      stmt.run('op-stage', 'stage', 'Stage Display', 'display', 'all', hashPin('0000'), now);
    }

    const orgRow = this.db
      .prepare(`SELECT value FROM app_meta WHERE key = 'org_settings'`)
      .get() as { value: string } | undefined;
    if (!orgRow) {
      const defaults: OrganizationSettings = {
        organizationName: 'All Access Production',
        scaleTier: 'medium',
        requireLanAuth: false,
      };
      this.db
        .prepare(`INSERT INTO app_meta (key, value) VALUES ('org_settings', ?)`)
        .run(JSON.stringify(defaults));
    }
  }

  getOrgSettings(): OrganizationSettings {
    const row = this.db
      .prepare(`SELECT value FROM app_meta WHERE key = 'org_settings'`)
      .get() as { value: string } | undefined;
    if (!row) {
      return {
        organizationName: 'All Access Production',
        scaleTier: 'medium',
        requireLanAuth: false,
      };
    }
    return JSON.parse(row.value) as OrganizationSettings;
  }

  updateOrgSettings(patch: Partial<OrganizationSettings>): OrganizationSettings {
    const next: OrganizationSettings = {
      ...this.getOrgSettings(),
      ...patch,
    };
    this.db
      .prepare(
        `INSERT INTO app_meta (key, value) VALUES ('org_settings', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(JSON.stringify(next));
    return next;
  }

  listOperators(): OperatorAccount[] {
    const rows = this.db
      .prepare('SELECT * FROM operators ORDER BY created_at ASC')
      .all() as OperatorRow[];
    return rows.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      role: r.role as OperatorRole,
      campusScope: r.campus_scope,
      createdAt: r.created_at,
      lastLoginAt: r.last_login_at,
    }));
  }

  createOrUpdateOperator(input: {
    id?: string;
    username: string;
    displayName: string;
    role: OperatorRole;
    campusScope?: string;
    pin?: string;
  }): OperatorAccount[] {
    const now = Date.now();
    const cleanUser = input.username.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '');
    if (!cleanUser) throw new Error('Username is required');

    const existing = input.id
      ? (this.db.prepare('SELECT * FROM operators WHERE id = ?').get(input.id) as
          | OperatorRow
          | undefined)
      : (this.db.prepare('SELECT * FROM operators WHERE username = ?').get(cleanUser) as
          | OperatorRow
          | undefined);

    if (existing) {
      const nextHash = input.pin?.trim() ? hashPin(input.pin.trim()) : existing.pin_hash;
      this.db
        .prepare(
          `UPDATE operators SET username = ?, display_name = ?, role = ?, campus_scope = ?, pin_hash = ? WHERE id = ?`,
        )
        .run(
          cleanUser,
          input.displayName.trim() || cleanUser,
          input.role,
          input.campusScope ?? 'all',
          nextHash,
          existing.id,
        );
    } else {
      const id = `op-${now}-${Math.random().toString(36).slice(2, 6)}`;
      const pinHash = hashPin(input.pin?.trim() || '1234');
      this.db
        .prepare(
          `INSERT INTO operators (id, username, display_name, role, campus_scope, pin_hash, created_at, last_login_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
        )
        .run(
          id,
          cleanUser,
          input.displayName.trim() || cleanUser,
          input.role,
          input.campusScope ?? 'all',
          pinHash,
          now,
        );
    }

    return this.listOperators();
  }

  deleteOperator(operatorId: string): OperatorAccount[] {
    const row = this.db.prepare('SELECT role FROM operators WHERE id = ?').get(operatorId) as
      | { role: string }
      | undefined;
    if (!row) return this.listOperators();
    if (row.role === 'admin') {
      const adminCount = (
        this.db
          .prepare(`SELECT COUNT(*) as cnt FROM operators WHERE role = 'admin'`)
          .get() as { cnt: number }
      ).cnt;
      if (adminCount <= 1) {
        throw new Error('At least one Admin operator must remain');
      }
    }
    this.db.prepare('DELETE FROM operators WHERE id = ?').run(operatorId);
    return this.listOperators();
  }

  login(username: string, pin: string): { token: string; operator: OperatorAccount } | null {
    const row = this.db
      .prepare('SELECT * FROM operators WHERE username = ?')
      .get(username.trim().toLowerCase()) as OperatorRow | undefined;
    if (!row) return null;
    if (!verifyPin(pin.trim(), row.pin_hash)) return null;

    const now = Date.now();
    this.db.prepare('UPDATE operators SET last_login_at = ? WHERE id = ?').run(now, row.id);

    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = now + 30 * 24 * 60 * 60 * 1000;
    this.db
      .prepare('INSERT INTO operator_sessions (token, operator_id, expires_at) VALUES (?, ?, ?)')
      .run(token, row.id, expiresAt);

    return {
      token,
      operator: {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        role: row.role as OperatorRole,
        campusScope: row.campus_scope,
        createdAt: row.created_at,
        lastLoginAt: now,
      },
    };
  }

  getOperatorByToken(token: string | undefined): OperatorAccount | null {
    if (!token) return null;
    const sess = this.db
      .prepare('SELECT * FROM operator_sessions WHERE token = ?')
      .get(token) as SessionRow | undefined;
    if (!sess) return null;
    if (sess.expires_at < Date.now()) {
      this.db.prepare('DELETE FROM operator_sessions WHERE token = ?').run(token);
      return null;
    }
    const row = this.db
      .prepare('SELECT * FROM operators WHERE id = ?')
      .get(sess.operator_id) as OperatorRow | undefined;
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      role: row.role as OperatorRole,
      campusScope: row.campus_scope,
      createdAt: row.created_at,
      lastLoginAt: row.last_login_at,
    };
  }

  logout(token: string): void {
    this.db.prepare('DELETE FROM operator_sessions WHERE token = ?').run(token);
  }

  changeOwnPin(operatorId: string, currentPin: string, newPin: string): void {
    const row = this.db
      .prepare('SELECT pin_hash FROM operators WHERE id = ?')
      .get(operatorId) as { pin_hash: string } | undefined;
    if (!row || !verifyPin(currentPin.trim(), row.pin_hash)) {
      throw new Error('Current PIN is incorrect');
    }
    const cleanNew = newPin.trim();
    if (cleanNew.length < 4) {
      throw new Error('New PIN must be at least 4 characters');
    }
    this.db
      .prepare('UPDATE operators SET pin_hash = ? WHERE id = ?')
      .run(hashPin(cleanNew), operatorId);
  }

  getRecommendedPresetForScale(scale: OrganizationScale): string {
    if (scale === 'mega') return 'preset-multi-room-td';
    if (scale === 'small') return 'preset-portable-essential';
    return 'preset-foh-audio';
  }
}
