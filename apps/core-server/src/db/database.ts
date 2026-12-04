import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type {
  AudioRouteConfig,
  AutomationRule,
  DashboardPreset,
  Room,
  RoomTimerState,
  ServiceItem,
  StageGearAssignment,
} from '@all-access/protocol';

export interface CoreDatabase {
  db: Database.Database;
  close(): void;
}

export function openDatabase(dbPath: string): CoreDatabase {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  initSchema(db);
  seedDefaultsIfEmpty(db);

  return {
    db,
    close: () => db.close(),
  };
}

function initSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      campus TEXT NOT NULL,
      color TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS service_items (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL,
      title TEXT NOT NULL,
      item_type TEXT NOT NULL,
      planned_duration_sec INTEGER NOT NULL,
      actual_duration_sec INTEGER,
      song_key TEXT,
      bpm REAL,
      arrangement TEXT,
      notes TEXT,
      pco_item_id TEXT,
      propresenter_cue TEXT
    );

    CREATE TABLE IF NOT EXISTS timer_states (
      room_id TEXT PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
      active_item_id TEXT,
      status TEXT NOT NULL,
      started_at_ms INTEGER,
      accumulated_ms INTEGER NOT NULL DEFAULT 0,
      planned_duration_ms INTEGER NOT NULL DEFAULT 0,
      cumulative_drift_ms INTEGER NOT NULL DEFAULT 0,
      target_end_epoch_ms INTEGER,
      warn_threshold_sec INTEGER NOT NULL DEFAULT 60,
      critical_threshold_sec INTEGER NOT NULL DEFAULT 15,
      updated_at_ms INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS presets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      description TEXT NOT NULL,
      is_locked INTEGER NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      room_scope TEXT NOT NULL DEFAULT 'single',
      layout_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audio_routes (
      id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL,
      driver_type TEXT NOT NULL,
      channel_index INTEGER NOT NULL,
      channel_label TEXT NOT NULL,
      target_role TEXT NOT NULL,
      calibration_offset_db REAL NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS telemetry_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id TEXT NOT NULL,
      service_item_id TEXT,
      ts_ms INTEGER NOT NULL,
      metric_type TEXT NOT NULL,
      value_num REAL NOT NULL,
      meta_json TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_telemetry_room_ts ON telemetry_logs(room_id, ts_ms);

    CREATE TABLE IF NOT EXISTS integration_configs (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      room_id TEXT,
      enabled INTEGER NOT NULL DEFAULT 0,
      config_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS automation_rules (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      trigger_type TEXT NOT NULL,
      trigger_match TEXT NOT NULL,
      action_type TEXT NOT NULL,
      action_config_json TEXT NOT NULL,
      last_fired_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS stage_gear_assignments (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
      member_name TEXT NOT NULL,
      role TEXT NOT NULL,
      mic_channel TEXT NOT NULL,
      rf_channel_id TEXT,
      bodypack_id TEXT,
      iem_mix TEXT NOT NULL,
      stage_input TEXT NOT NULL
    );
  `);
}

function seedDefaultsIfEmpty(db: Database.Database): void {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM rooms').get() as { cnt: number };
  if (row.cnt > 0) return;

  const now = Date.now();

  const rooms: Room[] = [
    {
      id: 'main-auditorium',
      name: 'Main Auditorium',
      campus: 'Central Campus',
      color: '#38bdf8',
      sortOrder: 0,
      createdAt: now,
    },
    {
      id: 'student-chapel',
      name: 'Student Chapel',
      campus: 'Central Campus',
      color: '#a855f7',
      sortOrder: 1,
      createdAt: now,
    },
    {
      id: 'broadcast-control',
      name: 'Broadcast Control',
      campus: 'Production Wing',
      color: '#22c55e',
      sortOrder: 2,
      createdAt: now,
    },
  ];

  const insertRoom = db.prepare(
    `INSERT INTO rooms (id, name, campus, color, sort_order, created_at)
     VALUES (@id, @name, @campus, @color, @sortOrder, @createdAt)`,
  );
  for (const r of rooms) insertRoom.run(r);

  const items: ServiceItem[] = [
    {
      id: 'main-1',
      roomId: 'main-auditorium',
      sortOrder: 0,
      title: 'Pre-Service Countdown',
      itemType: 'countdown',
      plannedDurationSec: 300,
      actualDurationSec: 300,
      songKey: null,
      bpm: null,
      arrangement: null,
      notes: 'House lights to 40% at 01:00 remaining. Walk-in music fade.',
      pcoItemId: 'pco-1001',
      propresenterCue: '01_Countdown_5m',
    },
    {
      id: 'main-2',
      roomId: 'main-auditorium',
      sortOrder: 1,
      title: 'Praise (Opener)',
      itemType: 'song',
      plannedDurationSec: 270,
      actualDurationSec: 282,
      songKey: 'A',
      bpm: 127,
      arrangement: 'Intro - V1 - C - V2 - C - Br - C - Out',
      notes: 'Tracks Ch 1-8 unmuted. Lead vocal handheld RF-01.',
      pcoItemId: 'pco-1002',
      propresenterCue: '02_Praise_A',
    },
    {
      id: 'main-3',
      roomId: 'main-auditorium',
      sortOrder: 2,
      title: 'Holy Forever',
      itemType: 'song',
      plannedDurationSec: 330,
      actualDurationSec: 324,
      songKey: 'Bb',
      bpm: 72,
      arrangement: 'V1 - PC - C - V2 - C - Br x2 - C - Tag',
      notes: 'Pad transition from A -> Bb. Haze at 15%.',
      pcoItemId: 'pco-1003',
      propresenterCue: '03_HolyForever_Bb',
    },
    {
      id: 'main-4',
      roomId: 'main-auditorium',
      sortOrder: 3,
      title: 'Host Welcome & Announcements',
      itemType: 'element',
      plannedDurationSec: 180,
      actualDurationSec: null,
      songKey: null,
      bpm: null,
      arrangement: null,
      notes: 'Center stage spot + RF-04 Lav. Lower Third graphics ready.',
      pcoItemId: 'pco-1004',
      propresenterCue: '04_Announcements',
    },
    {
      id: 'main-5',
      roomId: 'main-auditorium',
      sortOrder: 4,
      title: 'Sunday Message',
      itemType: 'message',
      plannedDurationSec: 2100,
      actualDurationSec: null,
      songKey: null,
      bpm: null,
      arrangement: null,
      notes: 'Pastor Lav RF-02 + Spare Handheld on stool. Record ISO + Program.',
      pcoItemId: 'pco-1005',
      propresenterCue: '05_Message_Notes',
    },
    {
      id: 'chapel-1',
      roomId: 'student-chapel',
      sortOrder: 0,
      title: 'Doors Open / Game Opener',
      itemType: 'element',
      plannedDurationSec: 420,
      actualDurationSec: null,
      songKey: null,
      bpm: null,
      arrangement: null,
      notes: 'MC Mic Ch 3 active.',
      pcoItemId: 'pco-2001',
      propresenterCue: 'Chapel_Opener',
    },
    {
      id: 'chapel-2',
      roomId: 'student-chapel',
      sortOrder: 1,
      title: 'Lion and the Lamb',
      itemType: 'song',
      plannedDurationSec: 285,
      actualDurationSec: null,
      songKey: 'G',
      bpm: 90,
      arrangement: 'Intro - V1 - C - V2 - C - Br - C',
      notes: 'Full band cue.',
      pcoItemId: 'pco-2002',
      propresenterCue: 'Chapel_Song1',
    },
    {
      id: 'bcast-1',
      roomId: 'broadcast-control',
      sortOrder: 0,
      title: 'Encoder Warmup & Color Bars',
      itemType: 'video',
      plannedDurationSec: 600,
      actualDurationSec: null,
      songKey: null,
      bpm: null,
      arrangement: null,
      notes: 'Verify Resi & YouTube stream ingest lock before T-00:05.',
      pcoItemId: null,
      propresenterCue: 'Bcast_Slate',
    },
  ];

  const insertItem = db.prepare(`
    INSERT INTO service_items (
      id, room_id, sort_order, title, item_type, planned_duration_sec,
      actual_duration_sec, song_key, bpm, arrangement, notes, pco_item_id, propresenter_cue
    ) VALUES (
      @id, @roomId, @sortOrder, @title, @itemType, @plannedDurationSec,
      @actualDurationSec, @songKey, @bpm, @arrangement, @notes, @pcoItemId, @propresenterCue
    )
  `);
  for (const item of items) insertItem.run(item);

  const insertTimer = db.prepare(`
    INSERT INTO timer_states (
      room_id, active_item_id, status, started_at_ms, accumulated_ms,
      planned_duration_ms, cumulative_drift_ms, target_end_epoch_ms,
      warn_threshold_sec, critical_threshold_sec, updated_at_ms
    ) VALUES (
      @roomId, @activeItemId, @status, @startedAtMs, @accumulatedMs,
      @plannedDurationMs, @cumulativeDriftMs, @targetEndEpochMs,
      @warnThresholdSec, @criticalThresholdSec, @updatedAtMs
    )
  `);

  const defaultTimers: RoomTimerState[] = [
    {
      roomId: 'main-auditorium',
      activeItemId: 'main-1',
      status: 'idle',
      startedAtMs: null,
      accumulatedMs: 0,
      plannedDurationMs: 300_000,
      cumulativeDriftMs: 0,
      targetEndEpochMs: now + 3480_000,
      warnThresholdSec: 60,
      criticalThresholdSec: 15,
      updatedAtMs: now,
    },
    {
      roomId: 'student-chapel',
      activeItemId: 'chapel-1',
      status: 'idle',
      startedAtMs: null,
      accumulatedMs: 0,
      plannedDurationMs: 420_000,
      cumulativeDriftMs: -35_000,
      targetEndEpochMs: now + 2700_000,
      warnThresholdSec: 60,
      criticalThresholdSec: 15,
      updatedAtMs: now,
    },
    {
      roomId: 'broadcast-control',
      activeItemId: 'bcast-1',
      status: 'idle',
      startedAtMs: null,
      accumulatedMs: 0,
      plannedDurationMs: 600_000,
      cumulativeDriftMs: 0,
      targetEndEpochMs: now + 4200_000,
      warnThresholdSec: 90,
      criticalThresholdSec: 20,
      updatedAtMs: now,
    },
  ];
  for (const t of defaultTimers) insertTimer.run(t);

  const presets: DashboardPreset[] = [
    {
      id: 'preset-portable-essential',
      name: 'Portable / Small Booth (50–300)',
      role: 'Single-Room Volunteer Booth',
      description: 'Clean 4-panel view for smaller churches: Show Timer, Run of Show, ProPresenter, and SPL.',
      isLocked: false,
      isDefault: false,
      roomScope: 'single',
      createdAt: now,
      updatedAt: now,
      widgets: [
        {
          id: 'w-sm-timer',
          widgetType: 'show-timer',
          title: 'Show Timer — Main Auditorium',
          roomId: 'main-auditorium',
          layout: { i: 'w-sm-timer', x: 0, y: 0, w: 6, h: 5, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-sm-pp',
          widgetType: 'propresenter',
          title: 'ProPresenter Slides & Auto-Track',
          roomId: 'main-auditorium',
          layout: { i: 'w-sm-pp', x: 6, y: 0, w: 6, h: 5, minW: 3, minH: 4 },
          settings: {},
        },
        {
          id: 'w-sm-ros',
          widgetType: 'run-of-show',
          title: 'Service Run of Show',
          roomId: 'main-auditorium',
          layout: { i: 'w-sm-ros', x: 0, y: 5, w: 8, h: 6, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-sm-spl',
          widgetType: 'spl-meter',
          title: 'Room SPL Meter',
          roomId: null,
          layout: { i: 'w-sm-spl', x: 8, y: 5, w: 4, h: 6, minW: 3, minH: 4 },
          settings: { targetDba: 92, warnDba: 96, critDba: 100 },
        },
        {
          id: 'w-sm-checklist',
          widgetType: 'service-checklist',
          title: 'Pre-Service Readiness',
          roomId: 'main-auditorium',
          layout: { i: 'w-sm-checklist', x: 0, y: 11, w: 6, h: 5, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-sm-notes',
          widgetType: 'production-notes',
          title: 'Shift Handover & Production Notes',
          roomId: 'main-auditorium',
          layout: { i: 'w-sm-notes', x: 6, y: 11, w: 6, h: 5, minW: 4, minH: 4 },
          settings: {},
        },
      ],
    },
    {
      id: 'preset-foh-audio',
      name: 'FOH Audio',
      role: 'Front of House Engineer',
      description: 'Show timer, SPL/RTA meters, Run of Show with key/BPM, RF wireless, and ASIO/Dante.',
      isLocked: false,
      isDefault: true,
      roomScope: 'single',
      createdAt: now,
      updatedAt: now,
      widgets: [
        {
          id: 'w-foh-timer',
          widgetType: 'show-timer',
          title: 'Show Timer — Main Auditorium',
          roomId: 'main-auditorium',
          layout: { i: 'w-foh-timer', x: 0, y: 0, w: 5, h: 5, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-foh-spl',
          widgetType: 'spl-meter',
          title: 'SPL Meter (dBA / dBC / Leq)',
          roomId: null,
          layout: { i: 'w-foh-spl', x: 5, y: 0, w: 3, h: 5, minW: 3, minH: 4 },
          settings: { targetDba: 95, warnDba: 98, critDba: 102 },
        },
        {
          id: 'w-foh-rta',
          widgetType: 'rta-analyzer',
          title: 'Real-Time Analyzer (FFT RTA)',
          roomId: null,
          layout: { i: 'w-foh-rta', x: 8, y: 0, w: 4, h: 5, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-foh-ros',
          widgetType: 'run-of-show',
          title: 'PCO Run of Show',
          roomId: 'main-auditorium',
          layout: { i: 'w-foh-ros', x: 0, y: 5, w: 4, h: 6, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-foh-rf',
          widgetType: 'rf-wireless',
          title: 'Shure & Sennheiser RF Monitor',
          roomId: null,
          layout: { i: 'w-foh-rf', x: 4, y: 5, w: 4, h: 6, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-foh-audio',
          widgetType: 'audio-devices',
          title: 'Windows ASIO / Dante & Routing',
          roomId: null,
          layout: { i: 'w-foh-audio', x: 8, y: 5, w: 4, h: 6, minW: 4, minH: 4 },
          settings: {},
        },
      ],
    },
    {
      id: 'preset-stage-manager',
      name: 'Stage Manager / Green Room',
      role: 'Stage & Talent Cueing',
      description: 'Countdown clock, service drift, ProPresenter slides, stage gear roster, and comms.',
      isLocked: false,
      isDefault: false,
      roomScope: 'single',
      createdAt: now,
      updatedAt: now,
      widgets: [
        {
          id: 'w-stg-timer',
          widgetType: 'show-timer',
          title: 'Stage Clock',
          roomId: 'main-auditorium',
          layout: { i: 'w-stg-timer', x: 0, y: 0, w: 6, h: 5, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-stg-drift',
          widgetType: 'over-under',
          title: 'Schedule Pacing',
          roomId: 'main-auditorium',
          layout: { i: 'w-stg-drift', x: 6, y: 0, w: 3, h: 5, minW: 3, minH: 3 },
          settings: {},
        },
        {
          id: 'w-stg-pp',
          widgetType: 'propresenter',
          title: 'ProPresenter Auto-Tracking',
          roomId: 'main-auditorium',
          layout: { i: 'w-stg-pp', x: 9, y: 0, w: 3, h: 5, minW: 3, minH: 4 },
          settings: {},
        },
        {
          id: 'w-stg-gear',
          widgetType: 'stage-gear',
          title: 'Mic, IEM & Stage Gear Roster',
          roomId: 'main-auditorium',
          layout: { i: 'w-stg-gear', x: 0, y: 5, w: 6, h: 6, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-stg-comms',
          widgetType: 'comms-transcript',
          title: 'ProdCom Live Headset Transcript',
          roomId: null,
          layout: { i: 'w-stg-comms', x: 6, y: 5, w: 6, h: 6, minW: 4, minH: 4 },
          settings: {},
        },
      ],
    },
    {
      id: 'preset-broadcast-director',
      name: 'Broadcast Director',
      role: 'Broadcast & Streaming Control',
      description: 'NDI/Resi video feeds, OBS/vMix/Q-SYS/Companion show control, and YouTube/Facebook metrics.',
      isLocked: false,
      isDefault: false,
      roomScope: 'all',
      createdAt: now,
      updatedAt: now,
      widgets: [
        {
          id: 'w-bc-video',
          widgetType: 'video-monitor',
          title: 'NDI / RTMP / Resi Video Feeds',
          roomId: null,
          layout: { i: 'w-bc-video', x: 0, y: 0, w: 6, h: 6, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-bc-ctrl',
          widgetType: 'show-control',
          title: 'OBS / vMix / Q-SYS / Companion',
          roomId: null,
          layout: { i: 'w-bc-ctrl', x: 6, y: 0, w: 6, h: 6, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-bc-metrics',
          widgetType: 'broadcast-metrics',
          title: 'YouTube, Facebook & Resi Health',
          roomId: null,
          layout: { i: 'w-bc-metrics', x: 0, y: 6, w: 6, h: 5, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-bc-timer',
          widgetType: 'show-timer',
          title: 'Main Auditorium Clock',
          roomId: 'main-auditorium',
          layout: { i: 'w-bc-timer', x: 6, y: 6, w: 6, h: 5, minW: 4, minH: 4 },
          settings: {},
        },
      ],
    },
    {
      id: 'preset-multi-room-td',
      name: 'Multi-Room Tech Director',
      role: 'Production / Technical Director',
      description: 'Multi-campus overview, Run of Show, Show Control & Rules, and LAN Display Status.',
      isLocked: false,
      isDefault: false,
      roomScope: 'all',
      createdAt: now,
      updatedAt: now,
      widgets: [
        {
          id: 'w-td-multi',
          widgetType: 'multi-room',
          title: 'Multi-Campus Live Overview',
          roomId: null,
          layout: { i: 'w-td-multi', x: 0, y: 0, w: 12, h: 5, minW: 6, minH: 4 },
          settings: {},
        },
        {
          id: 'w-td-ros',
          widgetType: 'run-of-show',
          title: 'Main Auditorium — Run of Show',
          roomId: 'main-auditorium',
          layout: { i: 'w-td-ros', x: 0, y: 5, w: 6, h: 6, minW: 4, minH: 4 },
          settings: {},
        },
        {
          id: 'w-td-sys',
          widgetType: 'system-status',
          title: 'LAN Displays, Plugins & Health',
          roomId: null,
          layout: { i: 'w-td-sys', x: 6, y: 5, w: 6, h: 6, minW: 3, minH: 3 },
          settings: {},
        },
      ],
    },
  ];

  const insertPreset = db.prepare(`
    INSERT INTO presets (
      id, name, role, description, is_locked, is_default,
      room_scope, layout_json, created_at, updated_at
    ) VALUES (
      @id, @name, @role, @description, @isLocked, @isDefault,
      @roomScope, @layoutJson, @createdAt, @updatedAt
    )
  `);
  for (const p of presets) {
    insertPreset.run({
      id: p.id,
      name: p.name,
      role: p.role,
      description: p.description,
      isLocked: p.isLocked ? 1 : 0,
      isDefault: p.isDefault ? 1 : 0,
      roomScope: p.roomScope,
      layoutJson: JSON.stringify(p.widgets),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    });
  }

  db.prepare(`INSERT INTO app_meta (key, value) VALUES ('active_preset_id', ?)`).run(
    'preset-foh-audio',
  );

  const defaultRoutes: AudioRouteConfig[] = [
    {
      id: 'route-spl-1',
      deviceId: 'default-wasapi-in',
      driverType: 'wasapi',
      channelIndex: 0,
      channelLabel: 'FOH Measurement Mic (Ch 1)',
      targetRole: 'spl_rta',
      calibrationOffsetDb: 94.0,
      enabled: true,
    },
    {
      id: 'route-bcast-1',
      deviceId: 'default-wasapi-in',
      driverType: 'wasapi',
      channelIndex: 1,
      channelLabel: 'Broadcast Program L/R (Ch 2)',
      targetRole: 'broadcast_meter',
      calibrationOffsetDb: 0,
      enabled: true,
    },
    {
      id: 'route-comms-1',
      deviceId: 'default-wasapi-in',
      driverType: 'wasapi',
      channelIndex: 3,
      channelLabel: 'Intercom Partyline A (Ch 4)',
      targetRole: 'comms_stt',
      calibrationOffsetDb: 0,
      enabled: true,
    },
  ];

  const insertRoute = db.prepare(`
    INSERT INTO audio_routes (
      id, device_id, driver_type, channel_index, channel_label,
      target_role, calibration_offset_db, enabled
    ) VALUES (
      @id, @deviceId, @driverType, @channelIndex, @channelLabel,
      @targetRole, @calibrationOffsetDb, @enabled
    )
  `);
  for (const rt of defaultRoutes) {
    insertRoute.run({ ...rt, enabled: rt.enabled ? 1 : 0 });
  }

  const defaultRules: AutomationRule[] = [
    {
      id: 'rule-song-lighting',
      name: 'Song Transition → Lighting OSC + Companion',
      enabled: true,
      triggerType: 'item.transition',
      triggerMatch: 'song',
      actionType: 'osc.send',
      actionConfig: { host: '127.0.0.1', port: 9000, address: '/lighting/worship/go', args: [1] },
      lastFiredAt: null,
    },
    {
      id: 'rule-timer-wrap',
      name: 'Timer Critical (<15s) → Companion Stage Alert',
      enabled: true,
      triggerType: 'timer.threshold',
      triggerMatch: 'critical',
      actionType: 'companion.press',
      actionConfig: { page: 1, row: 0, col: 3 },
      lastFiredAt: null,
    },
    {
      id: 'rule-pp-message',
      name: 'ProPresenter Message Cue → OBS Message Scene',
      enabled: true,
      triggerType: 'propresenter.slide_change',
      triggerMatch: '05_Message',
      actionType: 'obs.scene',
      actionConfig: { sceneName: 'Pastor Wide + Lower Third' },
      lastFiredAt: null,
    },
  ];

  const insertRule = db.prepare(`
    INSERT INTO automation_rules (
      id, name, enabled, trigger_type, trigger_match, action_type, action_config_json, last_fired_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const r of defaultRules) {
    insertRule.run(
      r.id,
      r.name,
      r.enabled ? 1 : 0,
      r.triggerType,
      r.triggerMatch,
      r.actionType,
      JSON.stringify(r.actionConfig),
      r.lastFiredAt,
    );
  }

  const defaultGear: StageGearAssignment[] = [
    {
      id: 'gear-1',
      roomId: 'main-auditorium',
      memberName: 'Jordan Vance',
      role: 'Worship Leader',
      micChannel: 'Handheld 1 (Ch 17)',
      rfChannelId: 'rf-shure-1',
      bodypackId: 'BP-01',
      iemMix: 'IEM Mix 1-2 (Stereo)',
      stageInput: 'Dante Ch 17',
    },
    {
      id: 'gear-2',
      roomId: 'main-auditorium',
      memberName: 'Pastor Marcus Cole',
      role: 'Teaching Pastor',
      micChannel: 'DPA 4088 Earset (Ch 18)',
      rfChannelId: 'rf-shure-2',
      bodypackId: 'BP-02',
      iemMix: 'None (Wedge Mute)',
      stageInput: 'Dante Ch 18',
    },
    {
      id: 'gear-3',
      roomId: 'main-auditorium',
      memberName: 'Elena Park',
      role: 'BGV / Keys',
      micChannel: 'Handheld 2 (Ch 19)',
      rfChannelId: 'rf-senn-1',
      bodypackId: 'BP-04',
      iemMix: 'IEM Mix 3-4 (Stereo)',
      stageInput: 'Dante Ch 19',
    },
    {
      id: 'gear-4',
      roomId: 'main-auditorium',
      memberName: 'Caleb Brooks',
      role: 'Host / Announcements',
      micChannel: 'Lav Backup (Ch 20)',
      rfChannelId: 'rf-senn-2',
      bodypackId: 'BP-05',
      iemMix: 'IEM Mix 5 (Mono)',
      stageInput: 'Dante Ch 20',
    },
  ];

  const insertGear = db.prepare(`
    INSERT INTO stage_gear_assignments (
      id, room_id, member_name, role, mic_channel, rf_channel_id, bodypack_id, iem_mix, stage_input
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const g of defaultGear) {
    insertGear.run(
      g.id,
      g.roomId,
      g.memberName,
      g.role,
      g.micChannel,
      g.rfChannelId,
      g.bodypackId,
      g.iemMix,
      g.stageInput,
    );
  }

  // Seed sample SPL & viewer history for the past 3 minutes so Post-Service Analytics works immediately
  const insertLog = db.prepare(`
    INSERT INTO telemetry_logs (room_id, service_item_id, ts_ms, metric_type, value_num, meta_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (let i = 30; i >= 1; i--) {
    const ts = now - i * 5000;
    const itemId = i > 20 ? 'main-1' : i > 10 ? 'main-2' : 'main-3';
    const spl = i > 20 ? 74 + Math.sin(i) * 2 : 93 + Math.sin(i * 0.7) * 3.5;
    insertLog.run('main-auditorium', itemId, ts, 'spl_dba', Number(spl.toFixed(1)), null);
    insertLog.run('main-auditorium', itemId, ts, 'viewer_yt', 410 + (30 - i) * 7, null);
    insertLog.run('main-auditorium', itemId, ts, 'viewer_fb', 185 + (30 - i) * 3, null);
  }
}
