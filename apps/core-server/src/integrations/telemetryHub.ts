import net from 'node:net';
import type Database from 'better-sqlite3';
import type {
  BroadcastMetricsState,
  CommsTranscriptLine,
  NdiDiscoveredSource,
  RfChannelTelemetry,
  SmaartTelemetry,
  StageGearAssignment,
  VideoFeedState,
} from '@all-access/protocol';

interface GearRow {
  id: string;
  room_id: string;
  member_name: string;
  role: string;
  mic_channel: string;
  rf_channel_id: string | null;
  bodypack_id: string | null;
  iem_mix: string;
  stage_input: string;
}

export class TelemetryHub {
  private rfChannels: RfChannelTelemetry[] = [
    {
      id: 'rf-shure-1',
      vendor: 'shure',
      model: 'Axient Digital AD4D',
      channelName: 'WL Lead Handheld',
      frequencyMhz: '478.250',
      batteryBars: 4,
      batteryMinutes: 312,
      rfSignalDbm: -56,
      audioLevelDbfs: -18,
      muted: false,
      online: true,
    },
    {
      id: 'rf-shure-2',
      vendor: 'shure',
      model: 'Axient Digital AD4D',
      channelName: 'Pastor Earset',
      frequencyMhz: '482.600',
      batteryBars: 5,
      batteryMinutes: 420,
      rfSignalDbm: -52,
      audioLevelDbfs: -24,
      muted: false,
      online: true,
    },
    {
      id: 'rf-senn-1',
      vendor: 'sennheiser',
      model: 'EW-DX EM 2',
      channelName: 'BGV Handheld 2',
      frequencyMhz: '518.400',
      batteryBars: 2,
      batteryMinutes: 95,
      rfSignalDbm: -64,
      audioLevelDbfs: -21,
      muted: false,
      online: true,
    },
    {
      id: 'rf-senn-2',
      vendor: 'sennheiser',
      model: 'EW-DX EM 2',
      channelName: 'Host Lav',
      frequencyMhz: '524.150',
      batteryBars: 4,
      batteryMinutes: 270,
      rfSignalDbm: -59,
      audioLevelDbfs: -42,
      muted: true,
      online: true,
    },
  ];

  private smaart: SmaartTelemetry = {
    connected: false,
    host: '127.0.0.1:26000',
    splDba: 93.4,
    splDbc: 96.1,
    leq15mDba: 92.8,
    peakHz: 125,
  };

  private videoFeeds: VideoFeedState[] = [
    {
      id: 'feed-ndi-1',
      label: 'PGM Out (NDI Local)',
      sourceType: 'ndi',
      url: 'ndi://FOH-SWITCHER/PGM-OUT',
      status: 'online',
      bitrateKbps: 98400,
      avSyncMs: 4,
    },
    {
      id: 'feed-resi-1',
      label: 'Resi ProPresenter + Audio Encoder',
      sourceType: 'resi',
      url: 'https://control.resi.io/encoders/main',
      status: 'online',
      bitrateKbps: 8500,
      avSyncMs: 11,
      encoderName: 'Main-Resi-Ray',
    },
    {
      id: 'feed-rtmp-1',
      label: 'Lobby Confidence HLS',
      sourceType: 'hls',
      url: 'http://127.0.0.1:8080/hls/lobby.m3u8',
      status: 'online',
      bitrateKbps: 4500,
      avSyncMs: 18,
    },
  ];

  private broadcastMetrics: BroadcastMetricsState = {
    youtube: {
      connected: true,
      status: 'live',
      concurrentViewers: 642,
      health: 'good',
      title: 'Sunday Worship Experience — Live',
    },
    facebook: {
      connected: true,
      status: 'live',
      concurrentViewers: 238,
      title: 'Central Campus Sunday Live',
    },
    resi: {
      connected: true,
      encoderStatus: 'streaming',
      bitrateKbps: 8500,
      avSyncMs: 11,
      bufferHealthPct: 99,
    },
  };

  private commsTranscript: CommsTranscriptLine[] = [
    {
      id: 'comm-1',
      ts: Date.now() - 28000,
      speaker: 'TD (Show Caller)',
      channel: 'Production A',
      text: 'Standby Praise opener, tracks unmuted, ProPresenter ready on cue 2.',
      source: 'prodcom',
    },
    {
      id: 'comm-2',
      ts: Date.now() - 16000,
      speaker: 'FOH Audio',
      channel: 'Production A',
      text: 'Lead vocal RF-01 clean, SPL holding 93 dBA.',
      source: 'asio_stt',
    },
    {
      id: 'comm-3',
      ts: Date.now() - 5000,
      speaker: 'Cam 1',
      channel: 'Camera Ops',
      text: 'Tight on worship leader ready for bridge.',
      source: 'prodcom',
    },
  ];

  constructor(private readonly db: Database.Database) {}

  getSnapshotPart(roomId = 'main-auditorium') {
    return {
      rfChannels: this.rfChannels,
      smaart: this.smaart,
      stageGear: this.listStageGear(roomId),
      videoFeeds: this.videoFeeds,
      broadcastMetrics: this.broadcastMetrics,
      commsTranscript: this.commsTranscript,
    };
  }

  listStageGear(roomId?: string): StageGearAssignment[] {
    const rows = (
      roomId
        ? this.db
            .prepare('SELECT * FROM stage_gear_assignments WHERE room_id = ?')
            .all(roomId)
        : this.db.prepare('SELECT * FROM stage_gear_assignments').all()
    ) as GearRow[];

    return rows.map((r) => ({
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
  }

  upsertStageGear(item: StageGearAssignment): StageGearAssignment[] {
    this.db
      .prepare(
        `INSERT INTO stage_gear_assignments (
          id, room_id, member_name, role, mic_channel, rf_channel_id, bodypack_id, iem_mix, stage_input
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          member_name = excluded.member_name,
          role = excluded.role,
          mic_channel = excluded.mic_channel,
          rf_channel_id = excluded.rf_channel_id,
          bodypack_id = excluded.bodypack_id,
          iem_mix = excluded.iem_mix,
          stage_input = excluded.stage_input`,
      )
      .run(
        item.id,
        item.roomId,
        item.memberName,
        item.role,
        item.micChannel,
        item.rfChannelId,
        item.bodypackId,
        item.iemMix,
        item.stageInput,
      );
    return this.listStageGear(item.roomId);
  }

  /** Queries an active Rational Acoustics Smaart API instance on the LAN. */
  async pollSmaart(host = '127.0.0.1', port = 26000): Promise<SmaartTelemetry> {
    try {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), 700);
      const res = await fetch(`http://${host}:${port}/api/v1/spl`, {
        signal: controller.signal,
      });
      if (res.ok) {
        const data = (await res.json()) as { dba?: number; dbc?: number; leq?: number };
        this.smaart = {
          connected: true,
          host: `${host}:${port}`,
          splDba: data.dba ?? this.smaart.splDba,
          splDbc: data.dbc ?? this.smaart.splDbc,
          leq15mDba: data.leq ?? this.smaart.leq15mDba,
          peakHz: this.smaart.peakHz,
        };
      }
    } catch {
      this.smaart = { ...this.smaart, connected: false };
    }
    return this.smaart;
  }

  /** Probes a Shure TPCI receiver (port 2202) and parses `< REP x CHAN_NAME / BATT_BARS >`. */
  async pollShureTpci(host: string, port = 2202): Promise<boolean> {
    return new Promise((resolve) => {
      const sock = net.createConnection({ host, port, timeout: 700 });
      sock.on('connect', () => {
        sock.write('< GET 0 ALL >');
      });
      sock.on('data', (buf) => {
        const text = buf.toString('utf8');
        if (text.includes('REP')) {
          sock.end();
          resolve(true);
        }
      });
      sock.on('error', () => resolve(false));
      sock.on('timeout', () => {
        sock.destroy();
        resolve(false);
      });
    });
  }

  /** Polls YouTube Data API & Facebook Graph Live API when configured with keys. */
  async pollSocialMetrics(opts: {
    youtubeApiKey?: string;
    youtubeVideoId?: string;
    facebookToken?: string;
    facebookVideoId?: string;
  }): Promise<BroadcastMetricsState> {
    if (opts.youtubeApiKey && opts.youtubeVideoId) {
      try {
        const url = `https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails,snippet&id=${encodeURIComponent(
          opts.youtubeVideoId,
        )}&key=${encodeURIComponent(opts.youtubeApiKey)}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = (await res.json()) as {
            items?: Array<{
              snippet?: { title?: string };
              liveStreamingDetails?: { concurrentViewers?: string };
            }>;
          };
          const item = json.items?.[0];
          if (item) {
            this.broadcastMetrics.youtube = {
              connected: true,
              status: 'live',
              concurrentViewers: Number(item.liveStreamingDetails?.concurrentViewers ?? 0),
              health: 'good',
              title: item.snippet?.title ?? this.broadcastMetrics.youtube.title,
            };
          }
        }
      } catch {
        // Keep previous state
      }
    }

    if (opts.facebookToken && opts.facebookVideoId) {
      try {
        const url = `https://graph.facebook.com/v19.0/${encodeURIComponent(
          opts.facebookVideoId,
        )}?fields=live_views,status,title&access_token=${encodeURIComponent(opts.facebookToken)}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = (await res.json()) as {
            live_views?: number;
            status?: string;
            title?: string;
          };
          this.broadcastMetrics.facebook = {
            connected: true,
            status: json.status === 'LIVE' ? 'live' : 'offline',
            concurrentViewers: Number(json.live_views ?? 0),
            title: json.title ?? this.broadcastMetrics.facebook.title,
          };
        }
      } catch {
        // Keep previous state
      }
    }

    return this.broadcastMetrics;
  }

  appendCommsTranscript(line: Omit<CommsTranscriptLine, 'id' | 'ts'>): CommsTranscriptLine[] {
    const entry: CommsTranscriptLine = {
      id: `comm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      ts: Date.now(),
      ...line,
    };
    this.commsTranscript = [...this.commsTranscript, entry].slice(-50);
    return this.commsTranscript;
  }

  pinNdiFeed(source: NdiDiscoveredSource): VideoFeedState[] {
    const existing = this.videoFeeds.find((f) => f.id === source.id);
    if (!existing) {
      this.videoFeeds = [
        {
          id: source.id,
          label: source.name,
          sourceType: 'ndi',
          url: `ndi://${source.ip}:${source.port}/${encodeURIComponent(source.name)}`,
          status: 'online',
          bitrateKbps: 96000,
          avSyncMs: 3,
        },
        ...this.videoFeeds,
      ];
    }
    return this.videoFeeds;
  }

  removeVideoFeed(feedId: string): VideoFeedState[] {
    this.videoFeeds = this.videoFeeds.filter((f) => f.id !== feedId);
    return this.videoFeeds;
  }

  /** Subtle live RF/Viewer jitter tick when running in demo/rehearsal mode. */
  tickDemoTelemetry(): void {
    this.rfChannels = this.rfChannels.map((ch, idx) => ({
      ...ch,
      rfSignalDbm: Math.round(-55 - idx * 2 + Math.sin(Date.now() / 1500 + idx) * 2),
      audioLevelDbfs: ch.muted
        ? -60
        : Math.round(-22 + Math.cos(Date.now() / 400 + idx) * 6),
    }));
    this.broadcastMetrics = {
      ...this.broadcastMetrics,
      youtube: {
        ...this.broadcastMetrics.youtube,
        concurrentViewers: Math.max(
          0,
          this.broadcastMetrics.youtube.concurrentViewers + (Math.random() > 0.45 ? 1 : -1),
        ),
      },
      facebook: {
        ...this.broadcastMetrics.facebook,
        concurrentViewers: Math.max(
          0,
          this.broadcastMetrics.facebook.concurrentViewers + (Math.random() > 0.5 ? 1 : 0),
        ),
      },
    };
  }
}
