import type Database from 'better-sqlite3';
import type {
  ChildCallAlert,
  ConsoleChannelStrip,
  ConsoleMirrorState,
  ConsoleModel,
  CrewPage,
  CrewPresenceMember,
  ServiceTimingEntry,
  StageGearAssignment,
  TapLinkRule,
  TapLinkState,
} from '@all-access/protocol';

const DEFAULT_CHANNELS: ConsoleChannelStrip[] = [
  { ch: 1, label: 'Lead Vox', color: '#38bdf8', faderDb: -2.0, muted: false, solo: false, phantom48v: false, meterLevel: 0.62, automixGroup: true },
  { ch: 2, label: 'BGV 1', color: '#38bdf8', faderDb: -7.5, muted: false, solo: false, phantom48v: false, meterLevel: 0.44, automixGroup: true },
  { ch: 3, label: 'BGV 2', color: '#38bdf8', faderDb: -8.0, muted: false, solo: false, phantom48v: false, meterLevel: 0.39, automixGroup: true },
  { ch: 4, label: 'Pastor Lav', color: '#f59e0b', faderDb: -1.5, muted: true, solo: false, phantom48v: false, meterLevel: 0.12, automixGroup: true },
  { ch: 5, label: 'Handheld 1', color: '#f59e0b', faderDb: -4.0, muted: true, solo: false, phantom48v: false, meterLevel: 0.08, automixGroup: true },
  { ch: 6, label: 'Keys L/R', color: '#34d399', faderDb: -6.0, muted: false, solo: false, phantom48v: false, meterLevel: 0.56, automixGroup: false },
  { ch: 7, label: 'EGTR', color: '#a78bfa', faderDb: -9.5, muted: false, solo: false, phantom48v: false, meterLevel: 0.51, automixGroup: false },
  { ch: 8, label: 'Bass DI', color: '#a78bfa', faderDb: -5.0, muted: false, solo: false, phantom48v: true, meterLevel: 0.58, automixGroup: false },
  { ch: 9, label: 'Drums Bus', color: '#f472b6', faderDb: -3.5, muted: false, solo: false, phantom48v: true, meterLevel: 0.68, automixGroup: false },
  { ch: 10, label: 'Tracks L/R', color: '#22d3ee', faderDb: -6.5, muted: false, solo: false, phantom48v: false, meterLevel: 0.54, automixGroup: false },
  { ch: 11, label: 'ProPresenter', color: '#94a3b8', faderDb: -12.0, muted: false, solo: false, phantom48v: false, meterLevel: 0.25, automixGroup: false },
  { ch: 12, label: 'Room Amb', color: '#94a3b8', faderDb: -14.0, muted: false, solo: false, phantom48v: true, meterLevel: 0.31, automixGroup: false },
];

const DEFAULT_TAPLINK_RULES: TapLinkRule[] = [
  { id: 'tap-welcome', cueMatch: 'welcome|countdown|intro', label: 'Plan a Visit', targetUrl: 'https://example.org/visit' },
  { id: 'tap-worship', cueMatch: 'praise|holy|worship|song', label: 'Worship Lyrics & Spotify', targetUrl: 'https://example.org/worship' },
  { id: 'tap-give', cueMatch: 'giv|offer|tithe|generosity', label: 'Give Online', targetUrl: 'https://example.org/give' },
  { id: 'tap-sermon', cueMatch: 'message|sermon|hebrews|notes', label: 'Message Notes & Groups', targetUrl: 'https://example.org/notes' },
];

export class ProductionExtrasStore {
  private consoleState: ConsoleMirrorState = {
    model: 'x32',
    connected: true,
    host: '192.168.1.40',
    automixHold: false,
    lastPcoPushAt: null,
    channels: DEFAULT_CHANNELS.map((c) => ({ ...c })),
  };

  private presenceMap = new Map<string, CrewPresenceMember>();
  private childCallByRoom: Record<string, ChildCallAlert | null> = {};
  private tapLinkState: TapLinkState;

  constructor(private readonly db: Database.Database) {
    this.initSchema();
    this.tapLinkState = this.loadTapLinkState();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS crew_pages (
        id TEXT PRIMARY KEY,
        target_operator_id TEXT,
        target_display_name TEXT NOT NULL,
        sender_name TEXT NOT NULL,
        message TEXT NOT NULL,
        urgent INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        confirmed_by_json TEXT NOT NULL DEFAULT '[]',
        confirmed_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS service_timing_logs (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        title TEXT NOT NULL,
        planned_sec INTEGER NOT NULL,
        actual_sec INTEGER NOT NULL,
        variance_sec INTEGER NOT NULL,
        completed_at INTEGER NOT NULL
      );
    `);
  }

  // ---------------- Console Mirror ----------------
  getConsoleState(): ConsoleMirrorState {
    return this.consoleState;
  }

  setConsoleModel(model: ConsoleModel, host?: string): ConsoleMirrorState {
    this.consoleState = {
      ...this.consoleState,
      model,
      host: host?.trim() || this.consoleState.host,
    };
    return this.consoleState;
  }

  setConsoleFader(ch: number, faderDb: number): ConsoleMirrorState {
    const clamped = Math.max(-60, Math.min(10, Math.round(faderDb * 10) / 10));
    this.consoleState = {
      ...this.consoleState,
      channels: this.consoleState.channels.map((c) =>
        c.ch === ch ? { ...c, faderDb: clamped } : c,
      ),
    };
    return this.consoleState;
  }

  toggleConsoleMute(ch: number, muted?: boolean): ConsoleMirrorState {
    this.consoleState = {
      ...this.consoleState,
      channels: this.consoleState.channels.map((c) =>
        c.ch === ch ? { ...c, muted: muted ?? !c.muted } : c,
      ),
    };
    return this.consoleState;
  }

  toggleConsoleSolo(ch: number): ConsoleMirrorState {
    this.consoleState = {
      ...this.consoleState,
      channels: this.consoleState.channels.map((c) =>
        c.ch === ch ? { ...c, solo: !c.solo } : c,
      ),
    };
    return this.consoleState;
  }

  toggleAutomixHold(enabled?: boolean): ConsoleMirrorState {
    const nextHold = enabled ?? !this.consoleState.automixHold;
    this.consoleState = {
      ...this.consoleState,
      automixHold: nextHold,
      channels: this.consoleState.channels.map((c) =>
        c.automixGroup
          ? {
              ...c,
              muted: nextHold ? false : c.muted,
              faderDb: nextHold && c.ch <= 3 ? -3.0 : c.faderDb,
            }
          : c,
      ),
    };
    return this.consoleState;
  }

  pushPcoMicNames(gear: StageGearAssignment[]): ConsoleMirrorState {
    const nextChannels = this.consoleState.channels.map((c, idx) => {
      const assigned = gear[idx];
      if (!assigned) return c;
      const shortPerson = assigned.memberName.split(' ')[0];
      return {
        ...c,
        label: `${shortPerson} (${assigned.micChannel || assigned.role.slice(0, 5)})`.slice(0, 14),
      };
    });
    this.consoleState = {
      ...this.consoleState,
      lastPcoPushAt: Date.now(),
      channels: nextChannels,
    };
    return this.consoleState;
  }

  tickConsoleMeters(ts: number): ConsoleMirrorState {
    const nextChannels = this.consoleState.channels.map((c, i) => {
      if (c.muted) return { ...c, meterLevel: 0.02 };
      const faderLinear = Math.max(0, Math.min(1, (c.faderDb + 45) / 55));
      const wave = 0.55 + 0.35 * Math.abs(Math.sin(ts / 340 + i * 1.1));
      return {
        ...c,
        meterLevel: Math.round(Math.min(0.98, faderLinear * wave) * 100) / 100,
      };
    });
    this.consoleState = { ...this.consoleState, channels: nextChannels };
    return this.consoleState;
  }

  // ---------------- Crew Paging & Presence ----------------
  listCrewPages(): CrewPage[] {
    const rows = this.db
      .prepare('SELECT * FROM crew_pages ORDER BY created_at DESC LIMIT 20')
      .all() as Array<{
      id: string;
      target_operator_id: string | null;
      target_display_name: string;
      sender_name: string;
      message: string;
      urgent: number;
      created_at: number;
      confirmed_by_json: string;
      confirmed_at: number | null;
    }>;

    return rows.map((r) => ({
      id: r.id,
      targetOperatorId: r.target_operator_id,
      targetDisplayName: r.target_display_name,
      senderName: r.sender_name,
      message: r.message,
      urgent: r.urgent === 1,
      createdAt: r.created_at,
      confirmedBy: JSON.parse(r.confirmed_by_json) as string[],
      confirmedAt: r.confirmed_at,
    }));
  }

  sendCrewPage(input: {
    targetOperatorId: string | null;
    targetDisplayName: string;
    senderName: string;
    message: string;
    urgent: boolean;
  }): CrewPage[] {
    const clean = input.message.trim();
    if (!clean) return this.listCrewPages();
    const now = Date.now();
    const id = `page-${now}-${Math.random().toString(36).slice(2, 6)}`;
    this.db
      .prepare(
        `INSERT INTO crew_pages (
          id, target_operator_id, target_display_name, sender_name, message, urgent, created_at, confirmed_by_json, confirmed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', NULL)`,
      )
      .run(
        id,
        input.targetOperatorId,
        input.targetDisplayName,
        input.senderName,
        clean,
        input.urgent ? 1 : 0,
        now,
      );
    return this.listCrewPages();
  }

  confirmCrewPage(pageId: string, actorName: string): CrewPage[] {
    const row = this.db
      .prepare('SELECT confirmed_by_json FROM crew_pages WHERE id = ?')
      .get(pageId) as { confirmed_by_json: string } | undefined;
    if (!row) return this.listCrewPages();
    const list = JSON.parse(row.confirmed_by_json) as string[];
    if (!list.includes(actorName)) list.push(actorName);
    this.db
      .prepare('UPDATE crew_pages SET confirmed_by_json = ?, confirmed_at = ? WHERE id = ?')
      .run(JSON.stringify(list), Date.now(), pageId);
    return this.listCrewPages();
  }

  upsertPresence(clientId: string, member: CrewPresenceMember): CrewPresenceMember[] {
    this.presenceMap.set(clientId, member);
    return this.listPresence();
  }

  setPresenceCheckIn(clientId: string, checkedIn: boolean): CrewPresenceMember[] {
    const existing = this.presenceMap.get(clientId);
    if (existing) {
      this.presenceMap.set(clientId, {
        ...existing,
        checkedIn,
        lastSeenAt: Date.now(),
      });
    }
    return this.listPresence();
  }

  removePresence(clientId: string): CrewPresenceMember[] {
    this.presenceMap.delete(clientId);
    return this.listPresence();
  }

  listPresence(): CrewPresenceMember[] {
    return Array.from(this.presenceMap.values()).sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }

  // ---------------- TapLink & Child Call ----------------
  private loadTapLinkState(): TapLinkState {
    const row = this.db
      .prepare(`SELECT value FROM app_meta WHERE key = 'taplink_state'`)
      .get() as { value: string } | undefined;
    if (row) {
      return JSON.parse(row.value) as TapLinkState;
    }
    const initial: TapLinkState = {
      defaultUrl: 'https://example.org/connect',
      activeLabel: 'Church Connect Hub',
      activeUrl: 'https://example.org/connect',
      matchedCue: null,
      tapCount: 0,
      rules: DEFAULT_TAPLINK_RULES,
    };
    this.persistTapLinkState(initial);
    return initial;
  }

  private persistTapLinkState(state: TapLinkState): void {
    this.db
      .prepare(
        `INSERT INTO app_meta (key, value) VALUES ('taplink_state', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(JSON.stringify(state));
  }

  getTapLinkState(): TapLinkState {
    return this.tapLinkState;
  }

  saveTapLinkConfig(defaultUrl: string, rules: TapLinkRule[]): TapLinkState {
    this.tapLinkState = {
      ...this.tapLinkState,
      defaultUrl: defaultUrl.trim() || this.tapLinkState.defaultUrl,
      rules,
    };
    this.persistTapLinkState(this.tapLinkState);
    return this.resolveTapLinkForCue(this.tapLinkState.matchedCue ?? '', '');
  }

  resolveTapLinkForCue(cueTitle: string, slideText = ''): TapLinkState {
    const haystack = `${cueTitle} ${slideText}`.trim().toLowerCase();
    const matched = this.tapLinkState.rules.find((rule) =>
      rule.cueMatch
        .split('|')
        .map((k) => k.trim().toLowerCase())
        .filter(Boolean)
        .some((kw) => haystack.includes(kw)),
    );

    const nextState: TapLinkState = {
      ...this.tapLinkState,
      activeLabel: matched ? matched.label : 'Connect Hub',
      activeUrl: matched ? matched.targetUrl : this.tapLinkState.defaultUrl,
      matchedCue: cueTitle || null,
    };
    this.tapLinkState = nextState;
    this.persistTapLinkState(nextState);
    return nextState;
  }

  recordTapRedirect(): { url: string; state: TapLinkState } {
    this.tapLinkState = {
      ...this.tapLinkState,
      tapCount: this.tapLinkState.tapCount + 1,
    };
    this.persistTapLinkState(this.tapLinkState);
    return { url: this.tapLinkState.activeUrl, state: this.tapLinkState };
  }

  setChildCall(roomId: string, code: string, note: string, sentBy: string): Record<string, ChildCallAlert | null> {
    this.childCallByRoom = {
      ...this.childCallByRoom,
      [roomId]: {
        roomId,
        code: code.trim().toUpperCase(),
        note: note.trim(),
        sentBy,
        updatedAtMs: Date.now(),
      },
    };
    return this.childCallByRoom;
  }

  clearChildCall(roomId: string): Record<string, ChildCallAlert | null> {
    this.childCallByRoom = {
      ...this.childCallByRoom,
      [roomId]: null,
    };
    return this.childCallByRoom;
  }

  getChildCalls(): Record<string, ChildCallAlert | null> {
    return this.childCallByRoom;
  }

  // ---------------- Service Planned vs Actual Timing Logs ----------------
  recordTimingEntry(input: Omit<ServiceTimingEntry, 'id'>): ServiceTimingEntry[] {
    const id = `tim-${input.completedAt}-${Math.random().toString(36).slice(2, 6)}`;
    this.db
      .prepare(
        `INSERT INTO service_timing_logs (id, room_id, title, planned_sec, actual_sec, variance_sec, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.roomId,
        input.title,
        input.plannedSec,
        input.actualSec,
        input.varianceSec,
        input.completedAt,
      );
    return this.listTimingHistory();
  }

  listTimingHistory(): ServiceTimingEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM service_timing_logs ORDER BY completed_at DESC LIMIT 30')
      .all() as Array<{
      id: string;
      room_id: string;
      title: string;
      planned_sec: number;
      actual_sec: number;
      variance_sec: number;
      completed_at: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      roomId: r.room_id,
      title: r.title,
      plannedSec: r.planned_sec,
      actualSec: r.actual_sec,
      varianceSec: r.variance_sec,
      completedAt: r.completed_at,
    }));
  }
}
