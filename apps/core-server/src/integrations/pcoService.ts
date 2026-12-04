import type Database from 'better-sqlite3';
import type {
  PcoLiveStatus,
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

export interface RoomPcoBinding {
  serviceTypeId: string;
  planId: string;
  liveId?: string;
}

export class PcoService {
  private lastPushedAtMs = 0;
  private cachedMePersonId: string | null = null;
  private cachedLiveLinks: Record<string, string> = {};
  private liveStatus: PcoLiveStatus = {
    connected: false,
    liveId: null,
    hasControl: false,
    controllerName: null,
    currentPcoItemId: null,
    lastError: null,
    lastSyncedAtMs: null,
  };

  constructor(private readonly db: Database.Database) {}

  getLiveStatus(): PcoLiveStatus {
    return this.liveStatus;
  }

  private hasCredentials(
    cfg?: Partial<PcoSyncConfig>,
  ): cfg is Partial<PcoSyncConfig> & { appId: string; secret: string } {
    return Boolean(cfg?.appId?.trim() && cfg?.secret?.trim());
  }

  private authHeader(appId: string, secret: string): string {
    return `Basic ${Buffer.from(`${appId}:${secret}`).toString('base64')}`;
  }

  getRoomBinding(roomId: string): RoomPcoBinding | null {
    const row = this.db
      .prepare('SELECT value FROM app_meta WHERE key = ?')
      .get(`pco_binding:${roomId}`) as { value: string } | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.value) as RoomPcoBinding;
    } catch {
      return null;
    }
  }

  setRoomBinding(roomId: string, binding: RoomPcoBinding): void {
    this.db
      .prepare(
        `INSERT INTO app_meta (key, value) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      )
      .run(`pco_binding:${roomId}`, JSON.stringify(binding));
  }

  private async getMePersonId(appId: string, secret: string): Promise<string | null> {
    if (this.cachedMePersonId) return this.cachedMePersonId;
    try {
      const res = await fetch('https://api.planningcenteronline.com/services/v2/me', {
        headers: { Authorization: this.authHeader(appId, secret), Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const json = (await res.json()) as { data?: { id?: string } };
      this.cachedMePersonId = json.data?.id ?? null;
      return this.cachedMePersonId;
    } catch {
      return null;
    }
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

    this.setRoomBinding(roomId, { serviceTypeId, planId: nextPlan.id });
    const { items } = this.syncDemoSundayPlan(roomId, nextPlan.title);
    return { plan: nextPlan, items };
  }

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

    this.setRoomBinding(roomId, {
      serviceTypeId: cfg.serviceTypeId,
      planId: cfg.planId,
    });
    this.replaceRoomItems(roomId, items);
    await this.fetchLiveState(roomId, cfg);
    return items;
  }

  /**
   * Queries PCO Services v2 Live session (handling both JSON:API array and single-object `data`).
   */
  async fetchLiveState(
    roomId: string,
    cfg: Partial<PcoSyncConfig>,
  ): Promise<PcoLiveStatus> {
    if (!this.hasCredentials(cfg)) {
      this.liveStatus = {
        ...this.liveStatus,
        connected: false,
        lastError: 'Missing PCO Application ID or Secret',
      };
      return this.liveStatus;
    }

    const binding = this.getRoomBinding(roomId);
    const serviceTypeId = binding?.serviceTypeId || cfg.serviceTypeId;
    const planId = binding?.planId || cfg.planId;
    if (!serviceTypeId || !planId) {
      this.liveStatus = {
        ...this.liveStatus,
        connected: false,
        lastError: 'Select and load a PCO plan first',
      };
      return this.liveStatus;
    }

    const baseUrl = `https://api.planningcenteronline.com/services/v2/service_types/${encodeURIComponent(
      serviceTypeId,
    )}/plans/${encodeURIComponent(planId)}/live`;
    const headers = {
      Authorization: this.authHeader(cfg.appId, cfg.secret),
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };

    try {
      const [meId, res] = await Promise.all([
        this.getMePersonId(cfg.appId, cfg.secret),
        fetch(`${baseUrl}?include=controller,current_item_time`, { headers }),
      ]);

      if (!res.ok) {
        this.liveStatus = {
          ...this.liveStatus,
          connected: false,
          lastError: `PCO Live HTTP ${res.status}`,
        };
        return this.liveStatus;
      }

      type LiveResource = {
        id: string;
        links?: Record<string, string>;
        relationships?: {
          current_item_time?: { data?: { id: string } | null };
          controller?: { data?: { id: string } | null };
        };
      };

      const json = (await res.json()) as {
        data?: LiveResource | LiveResource[] | null;
        included?: Array<{
          type: string;
          id: string;
          attributes?: Record<string, unknown>;
          relationships?: {
            item?: { data?: { id: string } | null };
          };
        }>;
      };

      const liveObj = Array.isArray(json.data) ? json.data[0] : json.data;
      if (!liveObj) {
        this.liveStatus = {
          connected: false,
          liveId: null,
          hasControl: false,
          controllerName: null,
          currentPcoItemId: null,
          lastError: 'No active PCO Live session for this plan yet',
          lastSyncedAtMs: Date.now(),
        };
        return this.liveStatus;
      }

      const liveId = liveObj.id;
      this.cachedLiveLinks = liveObj.links ?? {};
      if (binding && binding.liveId !== liveId) {
        this.setRoomBinding(roomId, { ...binding, liveId });
      }

      const controllerId = liveObj.relationships?.controller?.data?.id ?? null;
      const controllerPerson = json.included?.find(
        (inc) => inc.type === 'Person' && inc.id === controllerId,
      );
      const controllerName =
        (controllerPerson?.attributes?.full_name as string | undefined) ??
        (controllerId ? `Person #${controllerId}` : null);

      const currentTimeId = liveObj.relationships?.current_item_time?.data?.id;
      const timeInc = json.included?.find(
        (inc) => inc.type === 'ItemTime' && inc.id === currentTimeId,
      );
      const currentPcoItemId = timeInc?.relationships?.item?.data?.id ?? null;

      this.liveStatus = {
        connected: true,
        liveId,
        hasControl: Boolean(controllerId && (!meId || controllerId === meId)),
        controllerName,
        currentPcoItemId,
        lastError: null,
        lastSyncedAtMs: Date.now(),
      };
      return this.liveStatus;
    } catch (err) {
      this.liveStatus = {
        ...this.liveStatus,
        connected: false,
        lastError: err instanceof Error ? err.message : 'PCO Live request failed',
      };
      return this.liveStatus;
    }
  }

  async takeLiveControl(roomId: string, cfg: Partial<PcoSyncConfig>): Promise<PcoLiveStatus> {
    if (!this.hasCredentials(cfg)) return this.liveStatus;
    const binding = this.getRoomBinding(roomId);
    const serviceTypeId = binding?.serviceTypeId || cfg.serviceTypeId;
    const planId = binding?.planId || cfg.planId;
    if (!serviceTypeId || !planId) return this.liveStatus;

    const live = await this.fetchLiveState(roomId, cfg);
    if (!live.liveId) return live;

    if (!live.hasControl) {
      const url =
        this.cachedLiveLinks.toggle_control ||
        (this.cachedLiveLinks.self
          ? `${this.cachedLiveLinks.self.replace(/\/$/, '')}/toggle_control`
          : `https://api.planningcenteronline.com/services/v2/service_types/${encodeURIComponent(
              serviceTypeId,
            )}/plans/${encodeURIComponent(planId)}/live/toggle_control`);
      let res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: this.authHeader(cfg.appId, cfg.secret),
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
      });
      if (res.status === 404) {
        const altUrl = `https://api.planningcenteronline.com/services/v2/service_types/${encodeURIComponent(
          serviceTypeId,
        )}/plans/${encodeURIComponent(planId)}/live/${encodeURIComponent(live.liveId)}/toggle_control`;
        res = await fetch(altUrl, {
          method: 'POST',
          headers: {
            Authorization: this.authHeader(cfg.appId, cfg.secret),
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
        });
      }
      if (!res.ok) {
        this.liveStatus = {
          ...this.liveStatus,
          lastError: `Take Control failed: HTTP ${res.status}`,
        };
        return this.liveStatus;
      }
    }
    return this.fetchLiveState(roomId, cfg);
  }

  /**
   * Two-Way Push: Advances, rewinds, or steps PCO Services Live to match the dashboard's active item.
   */
  async pushLiveTransition(
    roomId: string,
    direction: 'next' | 'prev' | 'sync_item',
    targetPcoItemId: string | null,
    items: ServiceItem[],
    cfg: Partial<PcoSyncConfig>,
  ): Promise<boolean> {
    if (!this.hasCredentials(cfg)) return false;
    const binding = this.getRoomBinding(roomId);
    const serviceTypeId = binding?.serviceTypeId || cfg.serviceTypeId;
    const planId = binding?.planId || cfg.planId;
    if (!serviceTypeId || !planId) return false;

    const headers = {
      Authorization: this.authHeader(cfg.appId, cfg.secret),
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };

    const liveBase = `https://api.planningcenteronline.com/services/v2/service_types/${encodeURIComponent(
      serviceTypeId,
    )}/plans/${encodeURIComponent(planId)}/live`;

    let liveState = await this.fetchLiveState(roomId, cfg);
    if (!liveState.liveId) {
      const createRes = await fetch(liveBase, { method: 'POST', headers });
      if (!createRes.ok) {
        this.liveStatus = {
          ...this.liveStatus,
          lastError: `Could not start PCO Live session (HTTP ${createRes.status})`,
        };
        return false;
      }
      liveState = await this.fetchLiveState(roomId, cfg);
      if (!liveState.liveId) return false;
    }

    const buildActionUrls = (action: 'go_to_next_item' | 'go_to_previous_item' | 'toggle_control') => {
      const urls: string[] = [];
      if (this.cachedLiveLinks[action]) {
        urls.push(this.cachedLiveLinks[action]);
      }
      if (this.cachedLiveLinks.self) {
        urls.push(`${this.cachedLiveLinks.self.replace(/\/$/, '')}/${action}`);
      }
      // Singleton route: .../plans/{planId}/live/{action}
      urls.push(`${liveBase}/${action}`);
      // Id-scoped fallback route: .../plans/{planId}/live/{liveId}/{action}
      if (liveState.liveId) {
        urls.push(`${liveBase}/${encodeURIComponent(liveState.liveId)}/${action}`);
      }
      return Array.from(new Set(urls));
    };

    const postAction = async (action: 'go_to_next_item' | 'go_to_previous_item' | 'toggle_control') => {
      const urls = buildActionUrls(action);
      let lastRes: Response | null = null;
      for (const u of urls) {
        const res = await fetch(u, { method: 'POST', headers });
        lastRes = res;
        if (res.status !== 404) {
          return res;
        }
      }
      return lastRes!;
    };

    // Ensure our token holds Live control before stepping items
    if (!liveState.hasControl) {
      await postAction('toggle_control');
    }

    const postStep = async (action: 'go_to_next_item' | 'go_to_previous_item') => {
      let r = await postAction(action);
      if (r.status === 403 || r.status === 422) {
        await postAction('toggle_control');
        r = await postAction(action);
      }
      if (!r.ok) {
        this.liveStatus = {
          ...this.liveStatus,
          lastError: `PCO Live ${action} failed: HTTP ${r.status}`,
        };
        return false;
      }
      return true;
    };

    this.lastPushedAtMs = Date.now();
    let ok = true;

    if (direction === 'next') {
      ok = await postStep('go_to_next_item');
    } else if (direction === 'prev') {
      ok = await postStep('go_to_previous_item');
    } else if (targetPcoItemId) {
      const targetIdx = items.findIndex((i) => i.pcoItemId === targetPcoItemId);
      if (targetIdx >= 0) {
        const currentIdx = liveState.currentPcoItemId
          ? items.findIndex((i) => i.pcoItemId === liveState.currentPcoItemId)
          : -1;
        if (currentIdx !== targetIdx) {
          const delta = currentIdx < 0 ? targetIdx + 1 : targetIdx - currentIdx;
          const steps = Math.min(Math.abs(delta), 15);
          const action = delta > 0 ? 'go_to_next_item' : 'go_to_previous_item';
          for (let s = 0; s < steps; s++) {
            ok = (await postStep(action)) && ok;
          }
        }
      }
    }

    if (ok) {
      await this.fetchLiveState(roomId, cfg);
    }
    return ok;
  }

  wasRecentlyPushed(withinMs = 4500): boolean {
    return Date.now() - this.lastPushedAtMs < withinMs;
  }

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
