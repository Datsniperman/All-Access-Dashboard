import type Database from 'better-sqlite3';
import type {
  PcoPlanSummary,
  PcoServiceType,
  ServiceItem,
  StageGearAssignment,
} from '@all-access/protocol';

export interface PcoSyncConfig {
  appId: string;
  secret: string;
  serviceTypeId: string;
  planId: string;
}

export class PcoService {
  constructor(private readonly db: Database.Database) {}

  private hasCredentials(cfg?: Partial<PcoSyncConfig>): cfg is { appId: string; secret: string } {
    return Boolean(cfg?.appId?.trim() && cfg?.secret?.trim());
  }

  private authHeader(appId: string, secret: string): string {
    return `Basic ${Buffer.from(`${appId}:${secret}`).toString('base64')}`;
  }

  async listServiceTypes(cfg?: Partial<PcoSyncConfig>): Promise<{
    mode: 'live' | 'demo';
    serviceTypes: PcoServiceType[];
  }> {
    if (!this.hasCredentials(cfg)) {
      return {
        mode: 'demo',
        serviceTypes: [
          { id: 'demo-sunday', name: 'Sunday Morning Worship' },
          { id: 'demo-youth', name: 'Wednesday Student Night' },
        ],
      };
    }

    const res = await fetch('https://api.planningcenteronline.com/services/v2/service_types?per_page=50', {
      headers: {
        Authorization: this.authHeader(cfg.appId, cfg.secret),
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`PCO Service Types error HTTP ${res.status}`);
    }
    const body = (await res.json()) as {
      data?: Array<{ id: string; attributes: { name?: string } }>;
    };
    return {
      mode: 'live',
      serviceTypes: (body.data ?? []).map((d) => ({
        id: d.id,
        name: d.attributes.name ?? `Service Type ${d.id}`,
      })),
    };
  }

  async listPlans(
    serviceTypeId: string,
    cfg?: Partial<PcoSyncConfig>,
  ): Promise<{ mode: 'live' | 'demo'; plans: PcoPlanSummary[] }> {
    if (!this.hasCredentials(cfg)) {
      const now = new Date();
      const daysUntilSunday = (7 - now.getDay()) % 7;
      const makeSunday = (offsetWeeks: number, title: string, id: string): PcoPlanSummary => {
        const d = new Date(now);
        d.setDate(now.getDate() + daysUntilSunday + offsetWeeks * 7);
        const iso = d.toISOString().slice(0, 10);
        return {
          id,
          serviceTypeId,
          title,
          dates: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          sortDate: iso,
          seriesTitle: 'Unshakeable',
        };
      };

      return {
        mode: 'demo',
        plans: [
          makeSunday(0, 'This Week — Sunday Experience', 'demo-plan-week-0'),
          makeSunday(1, 'Next Week — Sunday Experience', 'demo-plan-week-1'),
          makeSunday(2, 'Week 3 — Vision Sunday', 'demo-plan-week-2'),
        ],
      };
    }

    const url = `https://api.planningcenteronline.com/services/v2/service_types/${encodeURIComponent(
      serviceTypeId,
    )}/plans?filter=future&order=sort_date&per_page=15`;
    const res = await fetch(url, {
      headers: {
        Authorization: this.authHeader(cfg.appId, cfg.secret),
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`PCO Plans error HTTP ${res.status}`);
    }
    const body = (await res.json()) as {
      data?: Array<{
        id: string;
        attributes: {
          title?: string | null;
          dates?: string;
          sort_date?: string;
          series_title?: string | null;
        };
      }>;
    };

    return {
      mode: 'live',
      plans: (body.data ?? []).map((d) => ({
        id: d.id,
        serviceTypeId,
        title: d.attributes.title || d.attributes.dates || `Plan ${d.id}`,
        dates: d.attributes.dates ?? '',
        sortDate: d.attributes.sort_date ?? '',
        seriesTitle: d.attributes.series_title ?? null,
      })),
    };
  }

  /**
   * Auto-picks the nearest upcoming weekly plan for `serviceTypeId` and syncs its Run of Show.
   */
  async syncNextWeeklyPlan(
    roomId: string,
    serviceTypeId: string,
    cfg?: Partial<PcoSyncConfig>,
  ): Promise<{ plan: PcoPlanSummary | null; items: ServiceItem[] }> {
    const { mode, plans } = await this.listPlans(serviceTypeId, cfg);
    const nextPlan = plans[0] ?? null;
    if (!nextPlan) {
      return { plan: null, items: [] };
    }

    if (mode === 'live' && this.hasCredentials(cfg)) {
      const items = await this.syncLivePlan(roomId, {
        appId: cfg.appId,
        secret: cfg.secret,
        serviceTypeId,
        planId: nextPlan.id,
      });
      return { plan: nextPlan, items };
    }

    const { items } = this.syncDemoSundayPlan(roomId, nextPlan.title);
    return { plan: nextPlan, items };
  }

  /**
   * Fetches a live Planning Center Services v2 plan (items, song keys, BPM, arrangements, team)
   * using Basic Auth (`appId:secret`) and persists them into `service_items`.
   */
  async syncLivePlan(roomId: string, cfg: PcoSyncConfig): Promise<ServiceItem[]> {
    const url = `https://api.planningcenteronline.com/services/v2/service_types/${encodeURIComponent(
      cfg.serviceTypeId,
    )}/plans/${encodeURIComponent(cfg.planId)}/items?include=song,arrangement,key`;

    const res = await fetch(url, {
      headers: {
        Authorization: this.authHeader(cfg.appId, cfg.secret),
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`PCO API returned HTTP ${res.status}: ${await res.text()}`);
    }

    const body = (await res.json()) as {
      data?: Array<{
        id: string;
        attributes: {
          title?: string;
          item_type?: string;
          length?: number;
          description?: string;
        };
        relationships?: {
          song?: { data?: { id: string } | null };
          arrangement?: { data?: { id: string } | null };
          key?: { data?: { id: string } | null };
        };
      }>;
      included?: Array<{
        type: string;
        id: string;
        attributes: Record<string, unknown>;
      }>;
    };

    const includedByKey = new Map<string, Record<string, unknown>>();
    for (const inc of body.included ?? []) {
      includedByKey.set(`${inc.type}:${inc.id}`, inc.attributes);
    }

    const items: ServiceItem[] = (body.data ?? []).map((entry, idx) => {
      const attr = entry.attributes;
      const arrId = entry.relationships?.arrangement?.data?.id;
      const keyId = entry.relationships?.key?.data?.id;
      const arrAttr = arrId ? includedByKey.get(`Arrangement:${arrId}`) : undefined;
      const keyAttr = keyId ? includedByKey.get(`Key:${keyId}`) : undefined;

      const rawType = (attr.item_type ?? 'element').toLowerCase();
      const itemType: ServiceItem['itemType'] =
        rawType === 'song' ? 'song' : rawType === 'media' ? 'video' : 'element';

      return {
        id: `${roomId}-pco-${entry.id}`,
        roomId,
        sortOrder: idx,
        title: attr.title ?? `Item ${idx + 1}`,
        itemType,
        plannedDurationSec: Number(attr.length ?? 180),
        actualDurationSec: null,
        songKey: (keyAttr?.starting_key as string | undefined) ?? null,
        bpm: arrAttr?.bpm ? Number(arrAttr.bpm) : null,
        arrangement: (arrAttr?.sequence_shorthand as string | undefined) ?? null,
        notes: attr.description ?? null,
        pcoItemId: entry.id,
        propresenterCue: attr.title ?? null,
      };
    });

    this.replaceRoomItems(roomId, items);
    return items;
  }

  /**
   * Simulates a two-way PCO Services sync for offline/demo rehearsal without PCO credentials.
   */
  syncDemoSundayPlan(
    roomId: string,
    planLabel = 'Sunday Experience',
  ): { items: ServiceItem[]; gear: StageGearAssignment[] } {
    const items: ServiceItem[] = [
      {
        id: `${roomId}-pco-1`,
        roomId,
        sortOrder: 0,
        title: 'Pre-Service Countdown',
        itemType: 'countdown',
        plannedDurationSec: 300,
        actualDurationSec: null,
        songKey: null,
        bpm: null,
        arrangement: null,
        notes: `PCO (${planLabel}): House lights 40% @ T-60s`,
        pcoItemId: 'pco-live-1',
        propresenterCue: '01_Countdown_5m',
      },
      {
        id: `${roomId}-pco-2`,
        roomId,
        sortOrder: 1,
        title: 'Gratitude',
        itemType: 'song',
        plannedDurationSec: 315,
        actualDurationSec: null,
        songKey: 'B',
        bpm: 78,
        arrangement: 'V1 - C - V2 - C - Br x2 - C - Out',
        notes: 'Acoustic intro, tracks Ch 1-8.',
        pcoItemId: 'pco-live-2',
        propresenterCue: '02_Gratitude_B',
      },
      {
        id: `${roomId}-pco-3`,
        roomId,
        sortOrder: 2,
        title: 'Praise (Live Arrangement)',
        itemType: 'song',
        plannedDurationSec: 270,
        actualDurationSec: null,
        songKey: 'A',
        bpm: 127,
        arrangement: 'Intro - V1 - C - V2 - C - Br - C - Tag',
        notes: 'Full band hit on downbeat.',
        pcoItemId: 'pco-live-3',
        propresenterCue: '03_Praise_A',
      },
      {
        id: `${roomId}-pco-4`,
        roomId,
        sortOrder: 3,
        title: 'Community Moments & Offering',
        itemType: 'element',
        plannedDurationSec: 210,
        actualDurationSec: null,
        songKey: null,
        bpm: null,
        arrangement: null,
        notes: 'Host RF-04 + Lower Thirds.',
        pcoItemId: 'pco-live-4',
        propresenterCue: '04_Announcements',
      },
      {
        id: `${roomId}-pco-5`,
        roomId,
        sortOrder: 4,
        title: 'Message: Unshakeable',
        itemType: 'message',
        plannedDurationSec: 1980,
        actualDurationSec: null,
        songKey: null,
        bpm: null,
        arrangement: null,
        notes: 'Pastor Lav RF-02 + Confidence Timer.',
        pcoItemId: 'pco-live-5',
        propresenterCue: '05_Message_Notes',
      },
    ];

    this.replaceRoomItems(roomId, items);

    const rows = this.db
      .prepare('SELECT * FROM stage_gear_assignments WHERE room_id = ?')
      .all(roomId) as Array<{
      id: string;
      room_id: string;
      member_name: string;
      role: string;
      mic_channel: string;
      rf_channel_id: string | null;
      bodypack_id: string | null;
      iem_mix: string;
      stage_input: string;
    }>;

    const gear: StageGearAssignment[] = rows.map((r) => ({
      id: r.id,
      roomId: r.room_id,
      memberName: r.member_name,
      role: r.role,
      micChannel: r.mic_channel,
      rfChannelId: r.rf_channel_id,
      bodypackId: r.bodypack_id,
      iemMix: r.iem_mix,
      stageInput: r.stage_input,
    }));

    return { items, gear };
  }

  private replaceRoomItems(roomId: string, items: ServiceItem[]): void {
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM service_items WHERE room_id = ?').run(roomId);
      const insert = this.db.prepare(`
        INSERT INTO service_items (
          id, room_id, sort_order, title, item_type, planned_duration_sec,
          actual_duration_sec, song_key, bpm, arrangement, notes, pco_item_id, propresenter_cue
        ) VALUES (
          @id, @roomId, @sortOrder, @title, @itemType, @plannedDurationSec,
          @actualDurationSec, @songKey, @bpm, @arrangement, @notes, @pcoItemId, @propresenterCue
        )
      `);
      for (const item of items) insert.run(item);

      if (items[0]) {
        this.db
          .prepare(
            `UPDATE timer_states SET active_item_id = ?, planned_duration_ms = ?, accumulated_ms = 0, started_at_ms = NULL, status = 'idle' WHERE room_id = ?`,
          )
          .run(items[0].id, items[0].plannedDurationSec * 1000, roomId);
      }
    });
    tx();
  }
}
