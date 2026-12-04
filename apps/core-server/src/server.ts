import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { WebSocketServer, WebSocket } from 'ws';
import {
  computeTimerMetrics,
  type AudioRouteConfig,
  type AutomationRule,
  type DashboardPreset,
  type IntegrationConfigRecord,
  type NdiDiscoveredSource,
  type OperatorRole,
  type OrganizationSettings,
  type ProductionAlert,
  type ServiceItem,
  type StageGearAssignment,
  type StageMessage,
  type SystemHealth,
  type SystemSnapshot,
  type TimerAction,
  type WsClientMessage,
  type WsServerMessage,
} from '@all-access/protocol';
import { openDatabase, type CoreDatabase } from './db/database.js';
import { TimerEngine } from './state/timerEngine.js';
import { PresetStore } from './state/presetStore.js';
import { SettingsStore } from './state/settingsStore.js';
import { AuthStore } from './state/authStore.js';
import { AudioBridge } from './audio/audioBridge.js';
import { PcoService, type PcoSyncConfig } from './integrations/pcoService.js';
import { NdiDiscovery } from './integrations/ndiDiscovery.js';
import { ProPresenterClient } from './integrations/proPresenterClient.js';
import { ShowControlHub } from './integrations/showControlHub.js';
import { OscEngine } from './automation/oscEngine.js';
import { RuleEngine } from './automation/ruleEngine.js';
import { TelemetryHub } from './integrations/telemetryHub.js';
import { AnalyticsReporting } from './analytics/reporting.js';
import { PluginManager } from './plugins/pluginManager.js';
import { buildEsp32Frame } from './esp32/esp32Feed.js';

export interface CoreServerOptions {
  port: number;
  host: string;
  dbPath: string;
  workspaceRoot: string;
  webDistDir?: string;
}

export interface CoreServerHandle {
  app: FastifyInstance;
  wss: WebSocketServer;
  db: CoreDatabase;
  timerEngine: TimerEngine;
  presetStore: PresetStore;
  audioBridge: AudioBridge;
  analytics: AnalyticsReporting;
  pluginManager: PluginManager;
  start(): Promise<string>;
  stop(): Promise<void>;
}

export function getLanUrls(port: number): string[] {
  const urls: string[] = [`http://localhost:${port}`];
  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const addr of entries) {
      if (addr.family === 'IPv4' && !addr.internal) {
        urls.push(`http://${addr.address}:${port}`);
      }
    }
  }
  return Array.from(new Set(urls));
}

export async function createCoreServer(options: CoreServerOptions): Promise<CoreServerHandle> {
  const startedAt = Date.now();
  const coreDb = openDatabase(options.dbPath);
  const timerEngine = new TimerEngine(coreDb.db);
  const presetStore = new PresetStore(coreDb.db);
  const settingsStore = new SettingsStore(coreDb.db);
  const authStore = new AuthStore(coreDb.db);
  const stageMessagesByRoom = new Map<string, StageMessage | null>();
  const pcoService = new PcoService(coreDb.db);
  const proPresenter = new ProPresenterClient();
  const showControl = new ShowControlHub(() => {
    broadcast({
      type: 'show.state',
      ts: Date.now(),
      payload: { ...showControl.getState(), pcoLive: pcoService.getLiveStatus() },
    });
  });
  const oscEngine = new OscEngine();
  const telemetryHub = new TelemetryHub(coreDb.db);
  const analytics = new AnalyticsReporting(coreDb.db);
  const pluginManager = new PluginManager(path.join(options.workspaceRoot, 'plugins'));
  const ndiDiscovery = new NdiDiscovery((ndiSources) => {
    broadcast({ type: 'telemetry.state', ts: Date.now(), payload: { ndiSources } });
  });

  const execFileAsync = promisify(execFile);
  const resolveNdiBinary = (): string | null => {
    const candidates = [
      process.env.ALL_ACCESS_NDI_BIN,
      path.join(options.workspaceRoot, 'target', 'release', 'all-access-ndi.exe'),
      path.join(options.workspaceRoot, 'target', 'debug', 'all-access-ndi.exe'),
      path.join(options.workspaceRoot, 'target', 'release', 'all-access-ndi'),
      path.join(options.workspaceRoot, 'target', 'debug', 'all-access-ndi'),
    ].filter((p): p is string => Boolean(p));
    return candidates.find((p) => fs.existsSync(p)) ?? null;
  };

  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true });

  const wss = new WebSocketServer({ noServer: true });
  const espWss = new WebSocketServer({ noServer: true });

  const broadcast = (msg: WsServerMessage): void => {
    const encoded = JSON.stringify(msg);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(encoded);
      }
    }
  };

  const buildHealth = (): SystemHealth => ({
    serverVersion: '1.0.0',
    platform: `${process.platform}-${process.arch}`,
    uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
    port: options.port,
    lanUrls: getLanUrls(options.port),
    connectedClients: wss.clients.size,
    audioEngineStatus: audioBridge.getStatus(),
    serverTimeMs: Date.now(),
    telemetryLoggingActive: true,
  });

  const buildAlerts = (): ProductionAlert[] => {
    const out: ProductionAlert[] = [];
    const now = Date.now();
    const timers = timerEngine.getAllTimersByRoom();
    for (const room of timerEngine.getRooms()) {
      const t = timers[room.id];
      if (t) {
        const m = computeTimerMetrics(t, now);
        if (m.alertLevel === 'overtime') {
          out.push({
            id: `alert-ot-${room.id}`,
            severity: 'crit',
            source: room.name,
            message: `${room.name} timer is OVERTIME`,
            ts: now,
          });
        }
      }
    }
    const tele = telemetryHub.getSnapshotPart('main-auditorium');
    for (const rf of tele.rfChannels) {
      if (rf.online && rf.batteryBars <= 2) {
        out.push({
          id: `alert-rf-${rf.id}`,
          severity: rf.batteryBars <= 1 ? 'crit' : 'warn',
          source: 'RF Wireless',
          message: `${rf.channelName} battery low (${rf.batteryBars}/5 · ${rf.batteryMinutes}m)`,
          ts: now,
        });
      }
    }
    const meters = audioBridge.getLatestMeters();
    for (const ch of meters.channels) {
      if (ch.clipping) {
        out.push({
          id: `alert-clip-${ch.routeId}`,
          severity: 'crit',
          source: 'Audio Input',
          message: `Channel ${ch.channelIndex + 1} clipping (${ch.peakDbfs} dBFS)`,
          ts: now,
        });
      }
    }
    const pcoLive = pcoService.getLiveStatus();
    if (pcoLive.lastError) {
      out.push({
        id: 'alert-pco-err',
        severity: 'warn',
        source: 'Planning Center',
        message: pcoLive.lastError,
        ts: now,
      });
    }
    return out;
  };

  const audioBridge = new AudioBridge(coreDb.db, options.workspaceRoot, {
    onDevices: (devices) => {
      broadcast({ type: 'audio.devices', ts: Date.now(), payload: devices });
    },
    onMeters: (frame) => {
      broadcast({ type: 'audio.meters', ts: Date.now(), payload: frame });
    },
    onRta: (frame) => {
      broadcast({ type: 'audio.rta', ts: Date.now(), payload: frame });
    },
    onMidiEvent: (evt) => {
      broadcast({ type: 'midi.event', ts: Date.now(), payload: evt });
    },
    onStatusChange: () => {
      broadcast({ type: 'system.health', ts: Date.now(), payload: buildHealth() });
    },
  });

  const ruleEngine = new RuleEngine(coreDb.db, oscEngine, audioBridge, showControl);

  const buildSnapshot = (): SystemSnapshot => {
    const stageMsgs: Record<string, StageMessage | null> = {};
    for (const r of timerEngine.getRooms()) {
      stageMsgs[r.id] = stageMessagesByRoom.get(r.id) ?? null;
    }
    return {
      serverTimeMs: Date.now(),
      setupCompleted: settingsStore.isSetupCompleted(),
      orgSettings: authStore.getOrgSettings(),
      operators: authStore.listOperators(),
      rooms: timerEngine.getRooms(),
      serviceItemsByRoom: timerEngine.getAllServiceItemsByRoom(),
      timersByRoom: timerEngine.getAllTimersByRoom(),
      stageMessagesByRoom: stageMsgs,
      presets: presetStore.listPresets(),
      activePresetId: presetStore.getActivePresetId(),
      audioDevices: audioBridge.getDevices(),
      audioRoutes: audioBridge.getRoutes(),
      audioMeters: audioBridge.getLatestMeters(),
      rtaSpectrum: audioBridge.getLatestRta(),
      midiPorts: audioBridge.getMidiPorts(),
      recentMidiEvents: audioBridge.getRecentMidiEvents(),
      proPresenter: proPresenter.getState(),
      pcoLive: pcoService.getLiveStatus(),
      ...showControl.getState(),
      automationRules: ruleEngine.listRules(),
      integrationConfigs: settingsStore.listIntegrations(),
      ndiSources: ndiDiscovery.getSources(),
      ...telemetryHub.getSnapshotPart('main-auditorium'),
      plugins: pluginManager.listInstalled(),
      alerts: buildAlerts(),
      health: buildHealth(),
    };
  };

  // WebSocket upgrade routing (`/ws` for dashboard, `/ws/esp32` for slim embedded telemetry)
  app.server.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url ?? '/';
    if (reqUrl.startsWith('/ws/esp32')) {
      espWss.handleUpgrade(request, socket, head, (ws) => {
        espWss.emit('connection', ws, request);
      });
      return;
    }
    if (reqUrl.startsWith('/ws')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
      return;
    }
    socket.destroy();
  });

  wss.on('connection', (ws) => {
    const snapshotMsg: WsServerMessage = {
      type: 'system.snapshot',
      ts: Date.now(),
      payload: buildSnapshot(),
    };
    ws.send(JSON.stringify(snapshotMsg));
    broadcast({ type: 'system.health', ts: Date.now(), payload: buildHealth() });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8')) as WsClientMessage;
        void handleWsClientMessage(msg, ws);
      } catch (err) {
        const errMsg: WsServerMessage = {
          type: 'server.error',
          ts: Date.now(),
          payload: { message: err instanceof Error ? err.message : 'Invalid WS payload' },
        };
        ws.send(JSON.stringify(errMsg));
      }
    });

    ws.on('close', () => {
      broadcast({ type: 'system.health', ts: Date.now(), payload: buildHealth() });
    });
  });

  async function applyTimerAndEvaluateRules(
    roomId: string,
    payload: TimerAction,
    pushToPco = true,
  ) {
    const { timer, itemsChanged } = timerEngine.applyCommand(roomId, payload);
    broadcast({ type: 'timer.state', ts: Date.now(), roomId, payload: timer });
    const items = timerEngine.getServiceItems(roomId);
    if (itemsChanged) {
      broadcast({ type: 'ros.updated', ts: Date.now(), roomId, payload: items });
    }
    if (
      payload.action === 'next_item' ||
      payload.action === 'prev_item' ||
      payload.action === 'jump_to_item'
    ) {
      const active = items.find((i) => i.id === timer.activeItemId);
      if (active) {
        if (pushToPco) {
          const pcoRec = settingsStore.listIntegrations().find((c) => c.provider === 'pco');
          const pcoCfg = (pcoRec?.config ?? {}) as Partial<PcoSyncConfig>;
          if (pcoCfg.appId && pcoCfg.secret) {
            const dir =
              payload.action === 'next_item'
                ? 'next'
                : payload.action === 'prev_item'
                  ? 'prev'
                  : 'sync_item';
            void pcoService
              .pushLiveTransition(roomId, dir, active.pcoItemId, items, pcoCfg)
              .then(() => {
                broadcast({
                  type: 'show.state',
                  ts: Date.now(),
                  payload: { pcoLive: pcoService.getLiveStatus() },
                });
              })
              .catch(() => {});
          }
        }

        const fired = await ruleEngine.evaluateTrigger('item.transition', active.itemType);
        if (fired.length > 0) {
          broadcast({
            type: 'show.state',
            ts: Date.now(),
            payload: { ...showControl.getState(), automationRules: ruleEngine.listRules() },
          });
        }
      }
    }
  }

  async function handleProPresenterResult(
    result: Awaited<ReturnType<ProPresenterClient['advanceSlide']>>,
    preferredRoomId = 'main-auditorium',
  ) {
    if (!result.changed) return;

    await ruleEngine.evaluateTrigger('propresenter.slide_change', result.cueName);

    if (result.state.autoTrackEnabled) {
      const candidateRoomIds = [
        preferredRoomId,
        ...timerEngine
          .getRooms()
          .map((r) => r.id)
          .filter((id) => id !== preferredRoomId),
      ];

      for (const roomId of candidateRoomIds) {
        const items = timerEngine.getServiceItems(roomId);
        const matched = proPresenter.matchCueToServiceItem(result.cueName, items);
        if (!matched) continue;

        const currentTimer = timerEngine.getTimerState(roomId);
        const itemChanged = currentTimer?.activeItemId !== matched.id;

        if (itemChanged || result.cueChanged) {
          await applyTimerAndEvaluateRules(roomId, {
            action: 'jump_to_item',
            itemId: matched.id,
          });
          await applyTimerAndEvaluateRules(roomId, { action: 'start' });
        } else if (currentTimer && currentTimer.status !== 'running') {
          await applyTimerAndEvaluateRules(roomId, { action: 'start' });
        }
        break;
      }
    }

    broadcast({
      type: 'show.state',
      ts: Date.now(),
      payload: {
        proPresenter: proPresenter.getState(),
        ...showControl.getState(),
        automationRules: ruleEngine.listRules(),
      },
    });
  }

  async function handleWsClientMessage(msg: WsClientMessage, ws: WebSocket): Promise<void> {
    switch (msg.type) {
      case 'client.hello':
        break;

      case 'timer.command':
        await applyTimerAndEvaluateRules(msg.roomId, msg.payload);
        break;

      case 'preset.activate': {
        const activePresetId = presetStore.activatePreset(msg.payload.presetId);
        broadcast({
          type: 'preset.updated',
          ts: Date.now(),
          payload: { presets: presetStore.listPresets(), activePresetId },
        });
        break;
      }

      case 'preset.save_layout': {
        const presets = presetStore.saveLayout(msg.payload.presetId, msg.payload.widgets);
        broadcast({
          type: 'preset.updated',
          ts: Date.now(),
          payload: { presets, activePresetId: presetStore.getActivePresetId() },
        });
        break;
      }

      case 'preset.toggle_lock': {
        const presets = presetStore.toggleLock(msg.payload.presetId, msg.payload.isLocked);
        broadcast({
          type: 'preset.updated',
          ts: Date.now(),
          payload: { presets, activePresetId: presetStore.getActivePresetId() },
        });
        break;
      }

      case 'audio.command': {
        if (msg.payload.action === 'refresh_devices') {
          audioBridge.refreshDevices();
        } else if (msg.payload.action === 'set_route') {
          const routes = audioBridge.upsertRoute(msg.payload.route);
          broadcast({ type: 'audio.routes', ts: Date.now(), payload: routes });
        } else if (msg.payload.action === 'toggle_simulation') {
          audioBridge.toggleSimulation(msg.payload.enabled);
        } else if (msg.payload.action === 'start_capture') {
          audioBridge.startCapture(
            msg.payload.deviceId,
            msg.payload.sampleRate,
            msg.payload.bufferSize,
          );
        } else if (msg.payload.action === 'stop_capture') {
          audioBridge.stopCapture();
        } else if (msg.payload.action === 'reset_leq') {
          audioBridge.resetLeq();
        } else if (msg.payload.action === 'set_rta_smoothing') {
          audioBridge.setRtaSmoothing(msg.payload.smoothing);
        }
        break;
      }

      case 'stage.command': {
        const nextMsg: StageMessage | null =
          msg.payload.action === 'clear'
            ? null
            : {
                roomId: msg.roomId,
                text: msg.payload.text.trim(),
                level: msg.payload.level,
                flash: msg.payload.flash,
                sentBy: msg.payload.sentBy,
                updatedAtMs: Date.now(),
              };
        stageMessagesByRoom.set(msg.roomId, nextMsg);
        broadcast({
          type: 'stage.message',
          ts: Date.now(),
          roomId: msg.roomId,
          payload: nextMsg,
        });
        break;
      }

      case 'show.command': {
        const p = msg.payload;
        if (p.target === 'propresenter') {
          if (p.action === 'toggle_autotrack') {
            proPresenter.toggleAutoTrack(Boolean(p.enabled));
            broadcast({
              type: 'show.state',
              ts: Date.now(),
              payload: { proPresenter: proPresenter.getState() },
            });
          } else if (p.action === 'next') {
            const result = await proPresenter.advanceSlide('next');
            await handleProPresenterResult(result, p.roomId ?? 'main-auditorium');
          } else if (p.action === 'prev') {
            const result = await proPresenter.advanceSlide('prev');
            await handleProPresenterResult(result, p.roomId ?? 'main-auditorium');
          } else if (p.action === 'trigger_cue' && p.cueName) {
            const result = proPresenter.triggerCue(p.cueName);
            await handleProPresenterResult(result, p.roomId ?? 'main-auditorium');
          }
        } else if (p.target === 'obs') {
          if (p.action === 'set_scene' && p.sceneName) showControl.setObsScene(p.sceneName);
          if (p.action === 'toggle_stream') showControl.toggleObsStream();
          if (p.action === 'toggle_record') showControl.toggleObsRecord();
          if (p.action === 'sync') {
            const obsRec = settingsStore.listIntegrations().find((c) => c.provider === 'obs');
            const cfg = obsRec?.config ?? {};
            showControl.syncObsNow(
              String(cfg.host ?? '127.0.0.1'),
              Number(cfg.port ?? 4455),
              String(cfg.password ?? ''),
            );
          }
          broadcast({ type: 'show.state', ts: Date.now(), payload: showControl.getState() });
        } else if (p.target === 'vmix') {
          await showControl.triggerVmix(p.action, p.input ?? 1);
          broadcast({ type: 'show.state', ts: Date.now(), payload: showControl.getState() });
        } else if (p.target === 'qsys') {
          await showControl.setQsysControl(p.name, p.value);
          broadcast({ type: 'show.state', ts: Date.now(), payload: showControl.getState() });
        } else if (p.target === 'companion') {
          await showControl.pressCompanionButton(p.page, p.row, p.col);
          broadcast({ type: 'show.state', ts: Date.now(), payload: showControl.getState() });
        } else if (p.target === 'pco') {
          if (p.action === 'sync_demo') {
            const { items, gear } = pcoService.syncDemoSundayPlan(p.roomId);
            broadcast({ type: 'ros.updated', ts: Date.now(), roomId: p.roomId, payload: items });
            const timer = timerEngine.getTimerState(p.roomId);
            if (timer) broadcast({ type: 'timer.state', ts: Date.now(), roomId: p.roomId, payload: timer });
            broadcast({ type: 'telemetry.state', ts: Date.now(), payload: { stageGear: gear } });
          }
        }
        break;
      }

      default: {
        const errMsg: WsServerMessage = {
          type: 'server.error',
          ts: Date.now(),
          payload: { message: 'Unsupported message type' },
        };
        ws.send(JSON.stringify(errMsg));
      }
    }
  }

  // ---------------- REST API Routes ----------------

  app.get('/api/health', async () => buildHealth());
  app.get('/api/snapshot', async () => buildSnapshot());

  app.post<{ Params: { roomId: string }; Body: TimerAction }>(
    '/api/rooms/:roomId/timer',
    async (request, reply) => {
      try {
        await applyTimerAndEvaluateRules(request.params.roomId, request.body);
        return timerEngine.getTimerState(request.params.roomId);
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : 'Failed to apply timer command',
        });
      }
    },
  );

  app.get('/api/presets', async () => ({
    presets: presetStore.listPresets(),
    activePresetId: presetStore.getActivePresetId(),
  }));

  app.post<{
    Body: {
      name: string;
      role: string;
      description: string;
      roomScope?: 'single' | 'all';
      widgets: DashboardPreset['widgets'];
    };
  }>('/api/presets', async (request) => {
    const created = presetStore.createOrImportPreset(request.body);
    const activePresetId = presetStore.activatePreset(created.id);
    const presets = presetStore.listPresets();
    broadcast({ type: 'preset.updated', ts: Date.now(), payload: { presets, activePresetId } });
    return created;
  });

  app.delete<{ Params: { id: string } }>('/api/presets/:id', async (request, reply) => {
    try {
      const presets = presetStore.deletePreset(request.params.id);
      const activePresetId = presetStore.getActivePresetId();
      broadcast({ type: 'preset.updated', ts: Date.now(), payload: { presets, activePresetId } });
      return { presets, activePresetId };
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Failed to delete preset',
      });
    }
  });

  app.get('/api/audio/devices', async () => ({
    devices: audioBridge.getDevices(),
    routes: audioBridge.getRoutes(),
    midiPorts: audioBridge.getMidiPorts(),
    status: audioBridge.getStatus(),
  }));

  app.post('/api/audio/refresh', async () => {
    audioBridge.refreshDevices();
    return { ok: true };
  });

  app.put<{ Body: AudioRouteConfig }>('/api/audio/routes', async (request) => {
    const routes = audioBridge.upsertRoute(request.body);
    broadcast({ type: 'audio.routes', ts: Date.now(), payload: routes });
    return routes;
  });

  app.delete<{ Params: { id: string } }>('/api/audio/routes/:id', async (request) => {
    const routes = audioBridge.deleteRoute(request.params.id);
    broadcast({ type: 'audio.routes', ts: Date.now(), payload: routes });
    return routes;
  });

  // Operator Auth, Roles & Organization Scale APIs
  app.get('/api/auth/me', async (request) => {
    const token = request.headers['x-operator-token'] as string | undefined;
    const operator = authStore.getOperatorByToken(token);
    return {
      operator,
      orgSettings: authStore.getOrgSettings(),
      operators: authStore.listOperators(),
    };
  });

  app.post<{ Body: { username: string; pin: string } }>(
    '/api/auth/login',
    async (request, reply) => {
      const res = authStore.login(request.body.username ?? '', request.body.pin ?? '');
      if (!res) {
        return reply.code(401).send({ error: 'Invalid operator username or PIN' });
      }
      return res;
    },
  );

  app.post('/api/auth/logout', async (request) => {
    const token = request.headers['x-operator-token'] as string | undefined;
    if (token) authStore.logout(token);
    return { ok: true };
  });

  app.get('/api/operators', async () => authStore.listOperators());

  app.post<{
    Body: {
      id?: string;
      username: string;
      displayName: string;
      role: OperatorRole;
      campusScope?: string;
      pin?: string;
    };
  }>('/api/operators', async (request, reply) => {
    try {
      const operators = authStore.createOrUpdateOperator(request.body);
      broadcast({
        type: 'settings.updated',
        ts: Date.now(),
        payload: {
          setupCompleted: settingsStore.isSetupCompleted(),
          orgSettings: authStore.getOrgSettings(),
          operators,
          integrationConfigs: settingsStore.listIntegrations(),
        },
      });
      return operators;
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Failed to save operator',
      });
    }
  });

  app.delete<{ Params: { id: string } }>('/api/operators/:id', async (request, reply) => {
    try {
      const operators = authStore.deleteOperator(request.params.id);
      broadcast({
        type: 'settings.updated',
        ts: Date.now(),
        payload: {
          setupCompleted: settingsStore.isSetupCompleted(),
          orgSettings: authStore.getOrgSettings(),
          operators,
          integrationConfigs: settingsStore.listIntegrations(),
        },
      });
      return operators;
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Failed to delete operator',
      });
    }
  });

  app.put<{ Body: Partial<OrganizationSettings> & { applyRecommendedPreset?: boolean } }>(
    '/api/org',
    async (request) => {
      const { applyRecommendedPreset, ...patch } = request.body;
      const orgSettings = authStore.updateOrgSettings(patch);
      let activePresetId = presetStore.getActivePresetId();
      if (applyRecommendedPreset) {
        const rec = authStore.getRecommendedPresetForScale(orgSettings.scaleTier);
        if (presetStore.listPresets().some((p) => p.id === rec)) {
          activePresetId = presetStore.activatePreset(rec);
          broadcast({
            type: 'preset.updated',
            ts: Date.now(),
            payload: { presets: presetStore.listPresets(), activePresetId },
          });
        }
      }
      broadcast({
        type: 'settings.updated',
        ts: Date.now(),
        payload: {
          setupCompleted: settingsStore.isSetupCompleted(),
          orgSettings,
          operators: authStore.listOperators(),
          integrationConfigs: settingsStore.listIntegrations(),
        },
      });
      return { orgSettings, activePresetId };
    },
  );

  // Run-of-Show Manual CRUD & Stage Messages (usable with or without PCO)
  app.post<{
    Params: { roomId: string };
    Body: Partial<ServiceItem> & { title: string; plannedDurationSec: number };
  }>('/api/rooms/:roomId/items', async (request) => {
    const items = timerEngine.upsertServiceItem(request.params.roomId, request.body);
    broadcast({ type: 'ros.updated', ts: Date.now(), roomId: request.params.roomId, payload: items });
    const timer = timerEngine.getTimerState(request.params.roomId);
    if (timer) broadcast({ type: 'timer.state', ts: Date.now(), roomId: request.params.roomId, payload: timer });
    return items;
  });

  app.delete<{ Params: { roomId: string; itemId: string } }>(
    '/api/rooms/:roomId/items/:itemId',
    async (request) => {
      const items = timerEngine.deleteServiceItem(request.params.roomId, request.params.itemId);
      broadcast({ type: 'ros.updated', ts: Date.now(), roomId: request.params.roomId, payload: items });
      const timer = timerEngine.getTimerState(request.params.roomId);
      if (timer) broadcast({ type: 'timer.state', ts: Date.now(), roomId: request.params.roomId, payload: timer });
      return items;
    },
  );

  app.post<{ Params: { roomId: string }; Body: { orderedIds: string[] } }>(
    '/api/rooms/:roomId/items/reorder',
    async (request) => {
      const items = timerEngine.reorderServiceItems(request.params.roomId, request.body.orderedIds);
      broadcast({ type: 'ros.updated', ts: Date.now(), roomId: request.params.roomId, payload: items });
      return items;
    },
  );

  app.post<{
    Params: { roomId: string };
    Body: { text: string; level?: 'info' | 'warn' | 'urgent'; flash?: boolean; sentBy?: string };
  }>('/api/rooms/:roomId/stage-message', async (request) => {
    const msg: StageMessage = {
      roomId: request.params.roomId,
      text: request.body.text.trim(),
      level: request.body.level ?? 'info',
      flash: Boolean(request.body.flash),
      sentBy: request.body.sentBy ?? 'Booth',
      updatedAtMs: Date.now(),
    };
    stageMessagesByRoom.set(request.params.roomId, msg);
    broadcast({ type: 'stage.message', ts: Date.now(), roomId: request.params.roomId, payload: msg });
    return msg;
  });

  app.delete<{ Params: { roomId: string } }>(
    '/api/rooms/:roomId/stage-message',
    async (request) => {
      stageMessagesByRoom.set(request.params.roomId, null);
      broadcast({ type: 'stage.message', ts: Date.now(), roomId: request.params.roomId, payload: null });
      return { ok: true };
    },
  );

  // Phase 3: PCO, Automation Rules, Companion inbound trigger, OBS connect, DIY adapter
  const getSavedPcoCfg = (): Partial<PcoSyncConfig> => {
    const rec = settingsStore.listIntegrations().find((c) => c.provider === 'pco');
    return (rec?.config ?? {}) as Partial<PcoSyncConfig>;
  };

  app.get('/api/pco/service-types', async () => {
    return pcoService.listServiceTypes(getSavedPcoCfg());
  });

  app.get<{ Querystring: { serviceTypeId?: string } }>('/api/pco/plans', async (request) => {
    const saved = getSavedPcoCfg();
    const stId = request.query.serviceTypeId || saved.serviceTypeId || 'demo-sunday';
    return pcoService.listPlans(stId, saved);
  });

  app.post<{ Body: { roomId: string; serviceTypeId?: string } }>(
    '/api/pco/auto-pull',
    async (request, reply) => {
      try {
        const saved = getSavedPcoCfg();
        const stId = request.body.serviceTypeId || saved.serviceTypeId || 'demo-sunday';
        const { plan, items } = await pcoService.syncNextWeeklyPlan(
          request.body.roomId,
          stId,
          saved,
        );
        broadcast({ type: 'ros.updated', ts: Date.now(), roomId: request.body.roomId, payload: items });
        const timer = timerEngine.getTimerState(request.body.roomId);
        if (timer) broadcast({ type: 'timer.state', ts: Date.now(), roomId: request.body.roomId, payload: timer });
        return { plan, items };
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : 'Auto-pull failed',
        });
      }
    },
  );

  app.post<{ Body: { roomId: string; mode: 'demo' | 'live'; config?: Partial<PcoSyncConfig> } }>(
    '/api/pco/sync',
    async (request, reply) => {
      try {
        const { roomId, mode, config } = request.body;
        const saved = getSavedPcoCfg();
        const merged: PcoSyncConfig = {
          appId: config?.appId || saved.appId || '',
          secret: config?.secret || saved.secret || '',
          serviceTypeId: config?.serviceTypeId || saved.serviceTypeId || 'demo-sunday',
          planId: config?.planId || saved.planId || '',
        };
        if (mode === 'live' && merged.appId && merged.secret && merged.planId) {
          const items = await pcoService.syncLivePlan(roomId, merged);
          broadcast({ type: 'ros.updated', ts: Date.now(), roomId, payload: items });
          const timer = timerEngine.getTimerState(roomId);
          if (timer) broadcast({ type: 'timer.state', ts: Date.now(), roomId, payload: timer });
          return { items };
        }
        const { items, gear } = pcoService.syncDemoSundayPlan(roomId);
        broadcast({ type: 'ros.updated', ts: Date.now(), roomId, payload: items });
        const timer = timerEngine.getTimerState(roomId);
        if (timer) broadcast({ type: 'timer.state', ts: Date.now(), roomId, payload: timer });
        broadcast({ type: 'telemetry.state', ts: Date.now(), payload: { stageGear: gear } });
        return { items, gear };
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : 'PCO sync failed',
        });
      }
    },
  );

  // Two-Way PCO Live Control & Sync endpoints
  app.post<{ Body: { roomId?: string } }>('/api/pco/live/take-control', async (request) => {
    const roomId = request.body.roomId ?? 'main-auditorium';
    const pcoLive = await pcoService.takeLiveControl(roomId, getSavedPcoCfg());
    broadcast({ type: 'show.state', ts: Date.now(), payload: { pcoLive } });
    return pcoLive;
  });

  app.post<{ Body: { roomId?: string } }>('/api/pco/live/sync', async (request) => {
    const roomId = request.body.roomId ?? 'main-auditorium';
    const pcoLive = await pcoService.fetchLiveState(roomId, getSavedPcoCfg());
    broadcast({ type: 'show.state', ts: Date.now(), payload: { pcoLive } });
    return pcoLive;
  });

  app.post('/api/show-control/obs/sync', async () => {
    const obsRec = settingsStore.listIntegrations().find((c) => c.provider === 'obs');
    const cfg = obsRec?.config ?? {};
    const obs = showControl.syncObsNow(
      String(cfg.host ?? '127.0.0.1'),
      Number(cfg.port ?? 4455),
      String(cfg.password ?? ''),
    );
    broadcast({ type: 'show.state', ts: Date.now(), payload: { obs } });
    return obs;
  });

  // NDI Auto-Discovery & Live MJPEG Video Stream endpoints
  app.get('/api/ndi/sources', async () => ndiDiscovery.getSources());
  app.post('/api/ndi/scan', async () => {
    ndiDiscovery.scan();
    const ndiBin = resolveNdiBinary();
    const nativeSources: NdiDiscoveredSource[] = [];
    if (ndiBin) {
      try {
        const { stdout } = await execFileAsync(ndiBin, ['--list'], { timeout: 3500 });
        const list = JSON.parse(stdout.trim() || '[]') as Array<{ name: string; url: string }>;
        const now = Date.now();
        for (const item of list) {
          if (!item.name) continue;
          const [ipPart, portPart] = item.url.split(':');
          nativeSources.push({
            id: `ndi:${item.name}`,
            name: item.name,
            host: ipPart || 'localhost',
            ip: ipPart || '127.0.0.1',
            port: Number(portPart) || 5961,
            groups: 'Public',
            lastSeenMs: now,
          });
        }
      } catch {
        // Fallback to mDNS sources only
      }
    }
    const mergedMap = new Map<string, NdiDiscoveredSource>();
    for (const s of ndiDiscovery.getSources()) mergedMap.set(s.id, s);
    for (const s of nativeSources) mergedMap.set(s.id, s);
    const sources = Array.from(mergedMap.values());
    broadcast({ type: 'telemetry.state', ts: Date.now(), payload: { ndiSources: sources } });
    return { ok: true, sources };
  });
  app.post<{ Body: NdiDiscoveredSource }>('/api/ndi/pin', async (request) => {
    const videoFeeds = telemetryHub.pinNdiFeed(request.body);
    broadcast({ type: 'telemetry.state', ts: Date.now(), payload: { videoFeeds } });
    return videoFeeds;
  });
  app.delete<{ Params: { id: string } }>('/api/video/feeds/:id', async (request) => {
    const videoFeeds = telemetryHub.removeVideoFeed(request.params.id);
    broadcast({ type: 'telemetry.state', ts: Date.now(), payload: { videoFeeds } });
    return videoFeeds;
  });

  app.get<{ Querystring: { name?: string; url?: string } }>(
    '/api/ndi/stream',
    async (request, reply) => {
      const ndiBin = resolveNdiBinary();
      const sourceName = request.query.name?.trim();
      if (!ndiBin || !sourceName) {
        return reply.code(404).send({
          error: !ndiBin ? 'all-access-ndi binary not built' : 'Missing NDI source name',
        });
      }

      reply.hijack();
      reply.raw.writeHead(200, {
        'Content-Type': 'multipart/x-mixed-replace; boundary=ndi',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Connection: 'close',
      });

      const args = ['--source', sourceName];
      if (request.query.url) {
        args.push('--url', request.query.url);
      }

      const child = spawn(ndiBin, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
      let buffer = Buffer.alloc(0);

      child.stdout.on('data', (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        while (buffer.length >= 4) {
          const frameLen = buffer.readUInt32LE(0);
          if (frameLen === 0 || frameLen > 10_000_000) {
            buffer = Buffer.alloc(0);
            break;
          }
          if (buffer.length < 4 + frameLen) break;
          const jpeg = buffer.subarray(4, 4 + frameLen);
          buffer = buffer.subarray(4 + frameLen);
          if (!reply.raw.writableEnded) {
            reply.raw.write(
              `--ndi\r\nContent-Type: image/jpeg\r\nContent-Length: ${jpeg.length}\r\n\r\n`,
            );
            reply.raw.write(jpeg);
            reply.raw.write('\r\n');
          }
        }
      });

      const cleanup = () => {
        if (!child.killed) child.kill();
        if (!reply.raw.writableEnded) reply.raw.end();
      };

      request.raw.on('close', cleanup);
      child.on('exit', () => {
        if (!reply.raw.writableEnded) reply.raw.end();
      });
    },
  );

  app.get('/api/automation/rules', async () => ruleEngine.listRules());
  app.post<{ Body: AutomationRule }>('/api/automation/rules', async (request) => {
    const rules = ruleEngine.upsertRule(request.body);
    broadcast({ type: 'show.state', ts: Date.now(), payload: { automationRules: rules } });
    return rules;
  });
  app.delete<{ Params: { id: string } }>('/api/automation/rules/:id', async (request) => {
    const rules = ruleEngine.deleteRule(request.params.id);
    broadcast({ type: 'show.state', ts: Date.now(), payload: { automationRules: rules } });
    return rules;
  });

  app.post<{ Body: { roomId?: string; action: TimerAction } }>(
    '/api/companion/trigger',
    async (request) => {
      const roomId = request.body.roomId ?? 'main-auditorium';
      await applyTimerAndEvaluateRules(roomId, request.body.action);
      return { ok: true, roomId };
    },
  );

  app.post<{ Body: { host: string; port: number; password?: string } }>(
    '/api/show-control/obs/connect',
    async (request) => {
      showControl.connectObs(request.body.host, request.body.port, request.body.password ?? '');
      return { ok: true };
    },
  );

  app.post<{
    Body: { protocol: 'http' | 'udp' | 'tcp'; host: string; port: number; payload: string };
  }>('/api/show-control/diy', async (request) => {
    const ok = await showControl.sendDiyControl(request.body);
    return { ok };
  });

  // Phase 4: Stage Gear, Comms Transcript, Post-Service Analytics & CSV Export
  app.post<{ Body: StageGearAssignment }>('/api/stage-gear', async (request) => {
    const stageGear = telemetryHub.upsertStageGear(request.body);
    broadcast({ type: 'telemetry.state', ts: Date.now(), payload: { stageGear } });
    return stageGear;
  });

  app.post<{
    Body: { speaker: string; channel: string; text: string; source?: 'prodcom' | 'asio_stt' | 'simulator' };
  }>('/api/comms/transcript', async (request) => {
    const commsTranscript = telemetryHub.appendCommsTranscript({
      speaker: request.body.speaker,
      channel: request.body.channel,
      text: request.body.text,
      source: request.body.source ?? 'prodcom',
    });
    broadcast({ type: 'telemetry.state', ts: Date.now(), payload: { commsTranscript } });
    return commsTranscript;
  });

  app.get<{ Params: { roomId: string } }>(
    '/api/analytics/:roomId/report',
    async (request, reply) => {
      const room = timerEngine.getRooms().find((r) => r.id === request.params.roomId);
      if (!room) return reply.code(404).send({ error: 'Room not found' });
      const items = timerEngine.getServiceItems(room.id);
      return analytics.buildPostServiceReport(room, items);
    },
  );

  app.get<{ Params: { roomId: string } }>(
    '/api/analytics/:roomId/report.csv',
    async (request, reply) => {
      const room = timerEngine.getRooms().find((r) => r.id === request.params.roomId);
      if (!room) return reply.code(404).send({ error: 'Room not found' });
      const items = timerEngine.getServiceItems(room.id);
      const report = analytics.buildPostServiceReport(room, items);
      const csv = analytics.exportReportCsv(report);
      return reply
        .header('Content-Type', 'text/csv; charset=utf-8')
        .header('Content-Disposition', `attachment; filename="${room.id}-post-service-report.csv"`)
        .send(csv);
    },
  );

  // Phase 5: Plugin Manager & ESP32 Telemetry Endpoint
  app.get('/api/plugins', async () => ({
    installed: pluginManager.listInstalled(),
    catalog: pluginManager.listCommunityCatalog(),
  }));

  app.post<{ Body: { pluginId: string } }>('/api/plugins/install', async (request, reply) => {
    try {
      const plugins = pluginManager.installFromCatalog(request.body.pluginId);
      broadcast({ type: 'telemetry.state', ts: Date.now(), payload: { plugins } });
      return { installed: plugins, catalog: pluginManager.listCommunityCatalog() };
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Failed to install plugin',
      });
    }
  });

  app.get<{ Params: { roomId: string } }>('/api/esp32/telemetry/:roomId', async (request) => {
    const timer = timerEngine.getTimerState(request.params.roomId);
    const items = timerEngine.getServiceItems(request.params.roomId);
    return buildEsp32Frame(
      request.params.roomId,
      timer ?? undefined,
      items,
      showControl.getState().obs.streaming,
    );
  });

  // Setup Wizard, Rooms & Integration Settings
  const applyEnabledIntegrations = async () => {
    const cfgs = settingsStore.listIntegrations().filter((c) => c.enabled);
    for (const c of cfgs) {
      const host = String(c.config.host ?? '127.0.0.1');
      if (c.provider === 'obs') {
        showControl.connectObs(host, Number(c.config.port ?? 4455), String(c.config.password ?? ''));
      } else if (c.provider === 'propresenter') {
        proPresenter.toggleAutoTrack(c.config.autoTrack !== false);
        await proPresenter.pollLive(host, Number(c.config.port ?? 1025));
      } else if (c.provider === 'vmix') {
        await showControl.pollVmix(host, Number(c.config.port ?? 8088));
      } else if (c.provider === 'smaart') {
        await telemetryHub.pollSmaart(host, Number(c.config.port ?? 26000));
      }
    }
  };

  app.get('/api/setup/status', async () => ({
    setupCompleted: settingsStore.isSetupCompleted(),
    integrationConfigs: settingsStore.listIntegrations(),
    rooms: timerEngine.getRooms(),
  }));

  app.post<{ Body: { completed: boolean } }>('/api/setup/complete', async (request) => {
    const setupCompleted = settingsStore.setSetupCompleted(Boolean(request.body.completed));
    await applyEnabledIntegrations();
    const integrationConfigs = settingsStore.listIntegrations();
    broadcast({
      type: 'settings.updated',
      ts: Date.now(),
      payload: { setupCompleted, integrationConfigs, rooms: timerEngine.getRooms() },
    });
    return { setupCompleted };
  });

  app.post<{ Body: { id?: string; name: string; campus: string; color: string } }>(
    '/api/rooms',
    async (request) => {
      const room = settingsStore.upsertRoom(request.body);
      const rooms = timerEngine.getRooms();
      broadcast({
        type: 'settings.updated',
        ts: Date.now(),
        payload: {
          setupCompleted: settingsStore.isSetupCompleted(),
          integrationConfigs: settingsStore.listIntegrations(),
          rooms,
        },
      });
      return { room, rooms };
    },
  );

  app.delete<{ Params: { id: string } }>('/api/rooms/:id', async (request, reply) => {
    try {
      settingsStore.deleteRoom(request.params.id);
      const rooms = timerEngine.getRooms();
      broadcast({
        type: 'settings.updated',
        ts: Date.now(),
        payload: {
          setupCompleted: settingsStore.isSetupCompleted(),
          integrationConfigs: settingsStore.listIntegrations(),
          rooms,
        },
      });
      return { rooms };
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : 'Failed to delete room',
      });
    }
  });

  app.get('/api/integrations', async () => settingsStore.listIntegrations());

  app.put<{
    Body: {
      provider: IntegrationConfigRecord['provider'];
      roomId?: string | null;
      enabled: boolean;
      config: Record<string, unknown>;
    };
  }>('/api/integrations', async (request) => {
    const integrationConfigs = settingsStore.upsertIntegration(request.body);
    await applyEnabledIntegrations();
    broadcast({
      type: 'settings.updated',
      ts: Date.now(),
      payload: { setupCompleted: settingsStore.isSetupCompleted(), integrationConfigs },
    });
    return integrationConfigs;
  });

  app.post<{
    Body: {
      provider: IntegrationConfigRecord['provider'];
      config: Record<string, unknown>;
    };
  }>('/api/integrations/test', async (request) => {
    const { provider, config } = request.body;
    const host = String(config.host ?? '127.0.0.1');
    const port = Number(config.port ?? 0);

    const tcpProbe = (h: string, p: number): Promise<boolean> =>
      new Promise((resolve) => {
        const sock = net.createConnection({ host: h, port: p, timeout: 900 });
        sock.on('connect', () => {
          sock.destroy();
          resolve(true);
        });
        sock.on('error', () => resolve(false));
        sock.on('timeout', () => {
          sock.destroy();
          resolve(false);
        });
      });

    try {
      if (provider === 'pco') {
        const appId = String(config.appId ?? '');
        const secret = String(config.secret ?? '');
        if (!appId || !secret) {
          return { ok: false, message: 'Enter both PCO Application ID and Secret first.' };
        }
        const auth = `Basic ${Buffer.from(`${appId}:${secret}`).toString('base64')}`;
        const res = await fetch('https://api.planningcenteronline.com/services/v2/service_types', {
          headers: { Authorization: auth },
        });
        return res.ok
          ? { ok: true, message: 'Authenticated with Planning Center Services v2!' }
          : { ok: false, message: `PCO returned HTTP ${res.status}` };
      }
      if (provider === 'propresenter') {
        const res = await fetch(`http://${host}:${port || 1025}/v1/presentation/active`, {
          signal: AbortSignal.timeout(1000),
        });
        return res.ok
          ? { ok: true, message: `Connected to ProPresenter on ${host}:${port || 1025}` }
          : { ok: false, message: `ProPresenter responded HTTP ${res.status}` };
      }
      if (provider === 'obs') {
        const ok = await tcpProbe(host, port || 4455);
        return ok
          ? { ok: true, message: `OBS WebSocket port ${port || 4455} is reachable on ${host}` }
          : { ok: false, message: `No response on ${host}:${port || 4455}. Enable Tools -> WebSocket Server Settings in OBS.` };
      }
      if (provider === 'vmix') {
        const res = await fetch(`http://${host}:${port || 8088}/api/`, {
          signal: AbortSignal.timeout(1000),
        });
        return res.ok
          ? { ok: true, message: `Connected to vMix HTTP API on ${host}:${port || 8088}` }
          : { ok: false, message: `vMix returned HTTP ${res.status}` };
      }
      if (provider === 'companion') {
        const res = await fetch(`http://${host}:${port || 8000}/`, {
          signal: AbortSignal.timeout(1000),
        });
        return res.ok
          ? { ok: true, message: `Bitfocus Companion reachable on ${host}:${port || 8000}` }
          : { ok: false, message: `Companion returned HTTP ${res.status}` };
      }
      if (provider === 'qsys' || provider === 'shure' || provider === 'sennheiser') {
        const defaultPort = provider === 'qsys' ? 1710 : provider === 'shure' ? 2202 : 45;
        const ok = await tcpProbe(host, port || defaultPort);
        return ok
          ? { ok: true, message: `TCP port ${port || defaultPort} reachable on ${host}` }
          : { ok: false, message: `Cannot reach ${host}:${port || defaultPort}. Check subnet/firewall.` };
      }
      if (provider === 'smaart') {
        const res = await fetch(`http://${host}:${port || 26000}/api/v1/spl`, {
          signal: AbortSignal.timeout(1000),
        });
        return res.ok
          ? { ok: true, message: `Smaart API reachable on ${host}:${port || 26000}` }
          : { ok: false, message: `Smaart API returned HTTP ${res.status}` };
      }
      if (provider === 'youtube') {
        const key = String(config.apiKey ?? '');
        const vid = String(config.videoId ?? '');
        if (!key || !vid) return { ok: false, message: 'Enter YouTube API Key and Video ID.' };
        const res = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${encodeURIComponent(vid)}&key=${encodeURIComponent(key)}`,
        );
        return res.ok
          ? { ok: true, message: 'YouTube Data API v3 verified!' }
          : { ok: false, message: `YouTube API returned HTTP ${res.status}` };
      }
      if (provider === 'facebook') {
        const tok = String(config.accessToken ?? '');
        const vid = String(config.videoId ?? '');
        if (!tok || !vid) return { ok: false, message: 'Enter Facebook Access Token and Live Video ID.' };
        const res = await fetch(
          `https://graph.facebook.com/v19.0/${encodeURIComponent(vid)}?fields=status&access_token=${encodeURIComponent(tok)}`,
        );
        return res.ok
          ? { ok: true, message: 'Facebook Graph Live API verified!' }
          : { ok: false, message: `Facebook Graph API returned HTTP ${res.status}` };
      }
      if (provider === 'osc') {
        await oscEngine.send(
          String(config.targetHost ?? '127.0.0.1'),
          Number(config.targetPort ?? 9000),
          '/all-access/ping',
          [1],
        );
        return { ok: true, message: `Sent UDP test packet /all-access/ping to ${config.targetHost ?? '127.0.0.1'}:${config.targetPort ?? 9000}` };
      }
      return { ok: true, message: `${provider.toUpperCase()} configuration saved.` };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Connection test failed',
      };
    }
  });

  // Serve built React web UI for LAN displays if available
  if (options.webDistDir && fs.existsSync(options.webDistDir)) {
    await app.register(fastifyStatic, {
      root: options.webDistDir,
      prefix: '/',
    });
    app.setNotFoundHandler((_req, reply) => {
      return reply.sendFile('index.html');
    });
  }

  let healthInterval: NodeJS.Timeout | null = null;
  let telemetryInterval: NodeJS.Timeout | null = null;
  let proPresenterInterval: NodeJS.Timeout | null = null;
  let pcoLiveInterval: NodeJS.Timeout | null = null;
  const lastAlertLevelByRoom = new Map<string, string>();

  return {
    app,
    wss,
    db: coreDb,
    timerEngine,
    presetStore,
    audioBridge,
    analytics,
    pluginManager,
    async start(): Promise<string> {
      audioBridge.start();
      ndiDiscovery.start();
      await applyEnabledIntegrations();
      // Auto-pull upcoming weekly PCO plan on boot if PCO auto-connect is enabled
      const pcoCfg = settingsStore.listIntegrations().find((c) => c.provider === 'pco');
      if (pcoCfg?.enabled && pcoCfg.config.autoPullWeekly !== false) {
        try {
          const stId = String(pcoCfg.config.serviceTypeId || 'demo-sunday');
          await pcoService.syncNextWeeklyPlan('main-auditorium', stId, pcoCfg.config as Partial<PcoSyncConfig>);
        } catch {
          // Keep existing items if PCO is unreachable at boot
        }
      }
      oscEngine.startListener(9001, (address) => {
        void ruleEngine.evaluateTrigger('osc.address', address);
      });
      const address = await app.listen({ port: options.port, host: options.host });

      healthInterval = setInterval(() => {
        if (wss.clients.size > 0) {
          broadcast({ type: 'system.health', ts: Date.now(), payload: buildHealth() });
        }
      }, 2000);

      // 250ms live ProPresenter Network API polling when enabled (non-overlapping)
      let ppPolling = false;
      proPresenterInterval = setInterval(() => {
        if (ppPolling) return;
        const ppCfg = settingsStore.listIntegrations().find((c) => c.provider === 'propresenter');
        if (!ppCfg?.enabled) return;
        ppPolling = true;
        const host = String(ppCfg.config.host ?? '127.0.0.1');
        const port = Number(ppCfg.config.port ?? 1025);
        void proPresenter
          .pollLive(host, port)
          .then((result) => {
            if (result.changed) {
              return handleProPresenterResult(result, ppCfg.roomId ?? 'main-auditorium');
            }
            return undefined;
          })
          .finally(() => {
            ppPolling = false;
          });
      }, 250);

      // 3-second two-way PCO Services Live poller (syncs inbound advances made inside PCO Live)
      pcoLiveInterval = setInterval(() => {
        if (pcoService.wasRecentlyPushed()) return;
        const pcoRec = settingsStore.listIntegrations().find((c) => c.provider === 'pco');
        if (!pcoRec?.enabled) return;
        const cfg = pcoRec.config as Partial<PcoSyncConfig>;
        if (!cfg.appId || !cfg.secret) return;

        for (const room of timerEngine.getRooms()) {
          void pcoService.fetchLiveState(room.id, cfg).then((live) => {
            broadcast({ type: 'show.state', ts: Date.now(), payload: { pcoLive: live } });
            if (!live.currentPcoItemId) return;
            const items = timerEngine.getServiceItems(room.id);
            const matched = items.find((i) => i.pcoItemId === live.currentPcoItemId);
            const timer = timerEngine.getTimerState(room.id);
            if (matched && timer && timer.activeItemId !== matched.id) {
              void applyTimerAndEvaluateRules(
                room.id,
                { action: 'jump_to_item', itemId: matched.id },
                false,
              );
            }
          });
        }
      }, 3000);

      // 1-second background telemetry logger + timer threshold rule evaluator + ESP32 broadcast
      telemetryInterval = setInterval(() => {
        telemetryHub.tickDemoTelemetry();
        const timers = timerEngine.getAllTimersByRoom();
        const meters = audioBridge.getLatestMeters();
        const splDba = meters.channels[0]?.splDba ?? telemetryHub.getSnapshotPart().smaart.splDba;
        const bm = telemetryHub.getSnapshotPart().broadcastMetrics;

        for (const [roomId, timer] of Object.entries(timers)) {
          const metrics = computeTimerMetrics(timer);
          const prevAlert = lastAlertLevelByRoom.get(roomId);
          if (prevAlert !== metrics.alertLevel) {
            lastAlertLevelByRoom.set(roomId, metrics.alertLevel);
            if (metrics.alertLevel === 'warning' || metrics.alertLevel === 'critical' || metrics.alertLevel === 'overtime') {
              void ruleEngine.evaluateTrigger('timer.threshold', metrics.alertLevel);
            }
          }
          if (timer.status === 'running') {
            analytics.logMetric(roomId, timer.activeItemId, 'spl_dba', splDba);
            analytics.logMetric(roomId, timer.activeItemId, 'viewer_yt', bm.youtube.concurrentViewers);
            analytics.logMetric(roomId, timer.activeItemId, 'viewer_fb', bm.facebook.concurrentViewers);
          }
        }

        if (wss.clients.size > 0) {
          const snapPart = telemetryHub.getSnapshotPart('main-auditorium');
          broadcast({
            type: 'telemetry.state',
            ts: Date.now(),
            payload: {
              rfChannels: snapPart.rfChannels,
              broadcastMetrics: snapPart.broadcastMetrics,
              alerts: buildAlerts(),
            },
          });
        }

        if (espWss.clients.size > 0) {
          const frame = buildEsp32Frame(
            'main-auditorium',
            timers['main-auditorium'],
            timerEngine.getServiceItems('main-auditorium'),
            showControl.getState().obs.streaming,
          );
          const json = JSON.stringify(frame);
          for (const client of espWss.clients) {
            if (client.readyState === WebSocket.OPEN) client.send(json);
          }
        }
      }, 1000);

      return address;
    },
    async stop(): Promise<void> {
      if (healthInterval) clearInterval(healthInterval);
      if (telemetryInterval) clearInterval(telemetryInterval);
      if (proPresenterInterval) clearInterval(proPresenterInterval);
      if (pcoLiveInterval) clearInterval(pcoLiveInterval);
      audioBridge.stop();
      ndiDiscovery.stop();
      oscEngine.stop();
      showControl.stop();
      for (const client of wss.clients) client.close();
      for (const client of espWss.clients) client.close();
      wss.close();
      espWss.close();
      await app.close();
      coreDb.close();
    },
  };
}
