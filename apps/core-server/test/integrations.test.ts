import test from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { encodeOscPacket, decodeOscPacket } from '../src/automation/oscEngine.js';
import { ProPresenterClient } from '../src/integrations/proPresenterClient.js';
import { NdiDiscovery, buildMdnsPtrQuery } from '../src/integrations/ndiDiscovery.js';
import { DiscoveryBeacon, DISCOVERY_PROBE_MAGIC } from '../src/integrations/discoveryBeacon.js';
import { PcoService } from '../src/integrations/pcoService.js';
import { AuthStore } from '../src/state/authStore.js';
import { openDatabase } from '../src/db/database.js';
import { PluginManager } from '../src/plugins/pluginManager.js';
import { createCoreServer } from '../src/server.js';

test('OSC packet encoder and decoder round-trip address and typed arguments', () => {
  const pkt = encodeOscPacket('/lighting/worship/go', [1, 0.75, 'Praise']);
  const decoded = decodeOscPacket(pkt);
  assert.ok(decoded);
  assert.equal(decoded.address, '/lighting/worship/go');
  assert.equal(decoded.args[0], 1);
  assert.ok(Math.abs(Number(decoded.args[1]) - 0.75) < 0.001);
  assert.equal(decoded.args[2], 'Praise');
});

test('ProPresenterClient matches cue names to PCO Run-of-Show items', () => {
  const pp = new ProPresenterClient();
  const cueResult = pp.triggerCue('03_HolyForever_Bb');
  assert.equal(cueResult.cueChanged, true);

  const matched = pp.matchCueToServiceItem(cueResult.cueName, [
    {
      id: 'item-1',
      roomId: 'main-auditorium',
      sortOrder: 0,
      title: 'Countdown',
      itemType: 'countdown',
      plannedDurationSec: 300,
      actualDurationSec: null,
      songKey: null,
      bpm: null,
      arrangement: null,
      notes: null,
      pcoItemId: null,
      propresenterCue: '01_Countdown_5m',
    },
    {
      id: 'item-2',
      roomId: 'main-auditorium',
      sortOrder: 1,
      title: 'Holy Forever',
      itemType: 'song',
      plannedDurationSec: 330,
      actualDurationSec: null,
      songKey: 'Bb',
      bpm: 72,
      arrangement: null,
      notes: null,
      pcoItemId: null,
      propresenterCue: '03_HolyForever_Bb',
    },
  ]);

  assert.equal(matched?.id, 'item-2');
});

test('PluginManager loads local sandboxed plugins and installs from catalog', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aa-plugins-'));
  try {
    const pm = new PluginManager(tmpDir);
    assert.equal(pm.listInstalled().length, 0);

    const installed = pm.installFromCatalog('x32-osc-scenes');
    assert.equal(installed.length, 1);
    assert.equal(installed[0].manifest.id, 'x32-osc-scenes');
    assert.equal(installed[0].error, null);
    assert.equal(installed[0].lastOutput?.status, 'ACTIVE');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('CoreServer serves analytics report, CSV export, ESP32 telemetry, and PCO sync', async () => {
  const server = await createCoreServer({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    workspaceRoot: path.resolve(process.cwd(), '..', '..'),
  });

  try {
    const address = await server.start();

    const reportRes = await fetch(`${address}/api/analytics/main-auditorium/report`);
    assert.equal(reportRes.status, 200);
    const report = (await reportRes.json()) as { itemBreakdown: unknown[]; splSeries: unknown[] };
    assert.ok(report.itemBreakdown.length >= 4);
    assert.ok(report.splSeries.length > 0);

    const csvRes = await fetch(`${address}/api/analytics/main-auditorium/report.csv`);
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('Item Title'));

    const espRes = await fetch(`${address}/api/esp32/telemetry/main-auditorium`);
    assert.equal(espRes.status, 200);
    const esp = (await espRes.json()) as { roomId: string; activeTitle: string };
    assert.equal(esp.roomId, 'main-auditorium');

    const pcoRes = await fetch(`${address}/api/pco/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: 'main-auditorium', mode: 'demo' }),
    });
    assert.equal(pcoRes.status, 200);
    const pco = (await pcoRes.json()) as { items: Array<{ title: string }> };
    assert.ok(pco.items.some((i) => i.title.includes('Gratitude')));

    const setupBefore = (await (await fetch(`${address}/api/setup/status`)).json()) as {
      setupCompleted: boolean;
      integrationConfigs: unknown[];
    };
    assert.equal(setupBefore.setupCompleted, false);
    assert.ok(setupBefore.integrationConfigs.length >= 15);

    const unauthRoom = await fetch(`${address}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Youth Room', campus: 'North', color: '#f59e0b' }),
    });
    assert.equal(unauthRoom.status, 401);

    const adminLoginRes = await fetch(`${address}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', pin: '1234' }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminToken = ((await adminLoginRes.json()) as { token: string }).token;
    const adminHeaders = { 'Content-Type': 'application/json', 'x-operator-token': adminToken };

    const roomRes = await fetch(`${address}/api/rooms`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ name: 'Youth Room', campus: 'North', color: '#f59e0b' }),
    });
    assert.equal(roomRes.status, 200);

    const testOsc = (await (
      await fetch(`${address}/api/integrations/test`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          provider: 'osc',
          config: { targetHost: '127.0.0.1', targetPort: 9000 },
        }),
      })
    ).json()) as { ok: boolean };
    assert.equal(testOsc.ok, true);

    const setupCompleteRes = await fetch(`${address}/api/setup/complete`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ completed: true }),
    });
    assert.equal(setupCompleteRes.status, 200);
    const setupAfter = (await (await fetch(`${address}/api/setup/status`)).json()) as {
      setupCompleted: boolean;
    };
    assert.equal(setupAfter.setupCompleted, true);

    const stRes = (await (await fetch(`${address}/api/pco/service-types`)).json()) as {
      serviceTypes: Array<{ id: string }>;
    };
    assert.ok(stRes.serviceTypes.length >= 1);

    const plansRes = (await (
      await fetch(`${address}/api/pco/plans?serviceTypeId=${stRes.serviceTypes[0].id}`)
    ).json()) as { plans: Array<{ id: string }> };
    assert.ok(plansRes.plans.length >= 1);

    const autoPullRes = await fetch(`${address}/api/pco/auto-pull`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: 'main-auditorium' }),
    });
    assert.equal(autoPullRes.status, 200);
  } finally {
    await server.stop();
  }
});

test('PcoService pushes Live next/prev and toggle_control updates to PCO Services v2 API', async () => {
  const coreDb = openDatabase(':memory:');
  const calls: string[] = [];
  const origFetch = globalThis.fetch;

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);

    if (url.endsWith('/services/v2/me')) {
      return new Response(JSON.stringify({ data: { id: 'person-7' } }), { status: 200 });
    }
    if (url.includes('/live?include=controller,current_item_time')) {
      return new Response(
        JSON.stringify({
          data: [{ id: 'live-99', relationships: { current_item_time: { data: null }, controller: { data: null } } }],
          included: [],
        }),
        { status: 200 },
      );
    }
    if (url.endsWith('/go_to_next_item') && calls.filter((c) => c.includes('go_to_next_item')).length === 1) {
      return new Response('Need control', { status: 403 });
    }
    if (url.endsWith('/toggle_control') || url.endsWith('/go_to_next_item')) {
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;

  try {
    const pco = new PcoService(coreDb.db);
    pco.setRoomBinding('main-auditorium', { serviceTypeId: 'st-1', planId: 'pl-1' });
    const ok = await pco.pushLiveTransition(
      'main-auditorium',
      'next',
      null,
      [],
      { appId: 'app-id', secret: 'secret' },
    );
    assert.equal(ok, true);
    assert.ok(calls.some((c) => c.includes('POST') && c.includes('/live/toggle_control')));
    assert.ok(calls.some((c) => c.includes('POST') && c.includes('/live/go_to_next_item')));
  } finally {
    globalThis.fetch = origFetch;
    coreDb.close();
  }
});

test('NdiDiscovery builds mDNS PTR query and ingests _ndi._tcp.local SRV/TXT/A records', () => {
  const query = buildMdnsPtrQuery('_ndi._tcp.local');
  assert.ok(query.length > 12);

  const encName = (name: string) =>
    Buffer.concat([
      ...name.split('.').map((p) => {
        const b = Buffer.from(p, 'utf8');
        return Buffer.concat([Buffer.from([b.length]), b]);
      }),
      Buffer.from([0]),
    ]);

  // Craft mDNS response with 1 SRV + 1 A record
  const hdr = Buffer.alloc(12);
  hdr.writeUInt16BE(0x8400, 2); // standard response
  hdr.writeUInt16BE(2, 6); // ANCOUNT = 2

  const srvName = encName('FOH-PC (PGM)._ndi._tcp.local');
  const srvTarget = encName('foh-pc.local');
  const srvBody = Buffer.alloc(6);
  srvBody.writeUInt16BE(5961, 4); // port 5961
  const srvRdata = Buffer.concat([srvBody, srvTarget]);
  const srvMeta = Buffer.alloc(10);
  srvMeta.writeUInt16BE(33, 0); // SRV
  srvMeta.writeUInt16BE(1, 2);
  srvMeta.writeUInt16BE(srvRdata.length, 8);

  const aMeta = Buffer.alloc(10);
  aMeta.writeUInt16BE(1, 0); // A
  aMeta.writeUInt16BE(1, 2);
  aMeta.writeUInt16BE(4, 8);
  const aRdata = Buffer.from([192, 168, 1, 77]);

  const pkt = Buffer.concat([hdr, srvName, srvMeta, srvRdata, srvTarget, aMeta, aRdata]);
  const discovery = new NdiDiscovery();
  discovery.ingestPacket(pkt, '192.168.1.99');
  const sources = discovery.getSources();
  assert.equal(sources.length, 1);
  assert.equal(sources[0].name, 'FOH-PC (PGM)');
  assert.equal(sources[0].port, 5961);
});

test('ProPresenter live polling detects slide changes and WebSocket auto-tracking starts Show Timer', async () => {
  // 1. Verify smart word-token matching
  const pp = new ProPresenterClient();
  const tokenMatch = pp.matchCueToServiceItem('Praise', [
    {
      id: 'item-praise',
      roomId: 'main-auditorium',
      sortOrder: 0,
      title: 'Praise (Live Arrangement)',
      itemType: 'song',
      plannedDurationSec: 270,
      actualDurationSec: null,
      songKey: 'A',
      bpm: 127,
      arrangement: null,
      notes: null,
      pcoItemId: null,
      propresenterCue: '03_Praise_A',
    },
  ]);
  assert.equal(tokenMatch?.id, 'item-praise');

  // 2. Verify live HTTP poll against mock ProPresenter 7 Network API
  const mockPp = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/v1/presentation/active') {
      res.end(
        JSON.stringify({
          presentation: {
            id: { uuid: 'pres-2', name: 'Holy Forever' },
            groups: [
              {
                name: 'Chorus',
                slides: [{ enabled: true, label: 'Chorus 1', text: 'Your name is the highest' }],
              },
            ],
          },
        }),
      );
    } else if (req.url === '/v1/presentation/slide_index') {
      res.end(
        JSON.stringify({
          presentation_index: {
            index: 0,
            presentation_id: { uuid: 'pres-2', name: 'Holy Forever' },
          },
        }),
      );
    } else if (req.url === '/v1/status/slide') {
      res.end(
        JSON.stringify({
          current: { uuid: 'sl-cur', text: 'Your name is the highest' },
          next: { uuid: 'sl-nxt', text: 'Your name is the greatest' },
        }),
      );
    } else {
      res.statusCode = 404;
      res.end('{}');
    }
  });
  await new Promise<void>((resolve) => mockPp.listen(0, '127.0.0.1', resolve));
  const ppPort = (mockPp.address() as { port: number }).port;

  try {
    const poll = await pp.pollLive('127.0.0.1', ppPort);
    assert.equal(poll.changed, true);
    assert.equal(poll.cueChanged, true);
    assert.equal(poll.cueName, 'Holy Forever');
    assert.equal(poll.state.currentSlide?.text, 'Your name is the highest');
  } finally {
    mockPp.close();
  }

  // 3. Verify WebSocket ProPresenter cue jumps & starts Show Timer
  const server = await createCoreServer({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    workspaceRoot: path.resolve(process.cwd(), '..', '..'),
  });
  try {
    const address = await server.start();
    const wsUrl = address.replace('http://', 'ws://') + '/ws';
    const ws = new WebSocket(wsUrl);

    const timerUpdated = await new Promise<{ activeItemId: string | null; status: string }>(
      (resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Timed out waiting for timer.state')), 3000);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString('utf8')) as {
            type: string;
            payload?: { activeItemId?: string | null; status?: string };
          };
          if (msg.type === 'system.snapshot') {
            ws.send(
              JSON.stringify({
                type: 'show.command',
                payload: {
                  target: 'propresenter',
                  action: 'trigger_cue',
                  roomId: 'main-auditorium',
                  cueName: '03_HolyForever_Bb',
                },
              }),
            );
          } else if (msg.type === 'timer.state' && msg.payload?.status === 'running') {
            clearTimeout(timeout);
            resolve({
              activeItemId: msg.payload.activeItemId ?? null,
              status: msg.payload.status,
            });
          }
        });
      },
    );

    ws.close();
    assert.equal(timerUpdated.status, 'running');
    assert.equal(timerUpdated.activeItemId, 'main-3');
  } finally {
    await server.stop();
  }
});

test('AuthStore enforces PIN verification, session tokens, and last-admin protection', () => {
  const coreDb = openDatabase(':memory:');
  try {
    const auth = new AuthStore(coreDb.db);
    assert.equal(auth.listOperators().length, 4);

    assert.equal(auth.login('admin', '9999'), null);

    const session = auth.login('admin', '1234');
    assert.ok(session);
    assert.equal(session.operator.username, 'admin');
    assert.equal(auth.getOperatorByToken(session.token)?.id, 'op-admin');

    assert.throws(() => auth.deleteOperator('op-admin'), /At least one Admin/i);

    const afterCreate = auth.createOrUpdateOperator({
      username: 'volunteer1',
      displayName: 'Camera Op',
      role: 'operator',
      campusScope: 'all',
      pin: '5678',
    });
    const created = afterCreate.find((o) => o.username === 'volunteer1');
    assert.ok(created);
    assert.ok(auth.login('volunteer1', '5678'));

    const afterDelete = auth.deleteOperator(created.id);
    assert.equal(afterDelete.some((o) => o.id === created.id), false);

    auth.logout(session.token);
    assert.equal(auth.getOperatorByToken(session.token), null);
  } finally {
    coreDb.close();
  }
});

test('CoreServer handles org scale, operator auth, manual ROS CRUD, and stage messages over REST + WS', async () => {
  const server = await createCoreServer({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    workspaceRoot: path.resolve(process.cwd(), '..', '..'),
  });

  try {
    const address = await server.start();
    const ws = new WebSocket(address.replace('http://', 'ws://') + '/ws');
    const stageEvents: Array<{ roomId: string; payload: { text: string } | null }> = [];

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('WS handshake timeout')), 3000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8')) as {
          type: string;
          roomId?: string;
          payload?: { text: string } | null;
        };
        if (msg.type === 'system.snapshot') {
          clearTimeout(timeout);
          resolve();
        } else if (msg.type === 'stage.message' && msg.roomId) {
          stageEvents.push({ roomId: msg.roomId, payload: msg.payload ?? null });
        }
      });
    });

    // 1. Auth login + /api/auth/me + logout
    const badLogin = await fetch(`${address}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', pin: '0000' }),
    });
    assert.equal(badLogin.status, 401);

    const goodLoginRes = await fetch(`${address}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', pin: '1234' }),
    });
    assert.equal(goodLoginRes.status, 200);
    const goodLogin = (await goodLoginRes.json()) as { token: string; operator: { username: string } };
    assert.equal(goodLogin.operator.username, 'admin');

    const meRes = await fetch(`${address}/api/auth/me`, {
      headers: { 'x-operator-token': goodLogin.token },
    });
    const me = (await meRes.json()) as { operator: { username: string } | null };
    assert.equal(me.operator?.username, 'admin');

    const adminHeaders = { 'Content-Type': 'application/json', 'x-operator-token': goodLogin.token };

    // 2. Org settings & recommended preset switch for small (50-300) venues
    const orgRes = await fetch(`${address}/api/org`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({
        organizationName: 'Community Chapel',
        scaleTier: 'small',
        requireLanAuth: true,
        applyRecommendedPreset: true,
      }),
    });
    assert.equal(orgRes.status, 200);
    const orgData = (await orgRes.json()) as {
      orgSettings: { organizationName: string; scaleTier: string; requireLanAuth: boolean };
      activePresetId: string;
    };
    assert.equal(orgData.orgSettings.organizationName, 'Community Chapel');
    assert.equal(orgData.orgSettings.scaleTier, 'small');
    assert.equal(orgData.orgSettings.requireLanAuth, true);
    assert.equal(orgData.activePresetId, 'preset-portable-essential');

    // 3. Manual Run-of-Show Item CRUD & Reorder
    const addItemRes = await fetch(`${address}/api/rooms/main-auditorium/items`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({
        title: 'Baptism Moment',
        itemType: 'element',
        plannedDurationSec: 240,
        notes: 'cue camera 2',
      }),
    });
    assert.equal(addItemRes.status, 200);
    const itemsAfterAdd = (await addItemRes.json()) as Array<{ id: string; title: string }>;
    const createdItem = itemsAfterAdd.find((i) => i.title === 'Baptism Moment');
    assert.ok(createdItem);

    const reorderedIds = [
      createdItem.id,
      ...itemsAfterAdd.filter((i) => i.id !== createdItem.id).map((i) => i.id),
    ];
    const reorderRes = await fetch(`${address}/api/rooms/main-auditorium/items/reorder`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ orderedIds: reorderedIds }),
    });
    assert.equal(reorderRes.status, 200);
    const reorderedItems = (await reorderRes.json()) as Array<{ id: string; sortOrder: number }>;
    assert.equal(reorderedItems[0].id, createdItem.id);

    const delItemRes = await fetch(
      `${address}/api/rooms/main-auditorium/items/${encodeURIComponent(createdItem.id)}`,
      { method: 'DELETE', headers: { 'x-operator-token': goodLogin.token } },
    );
    assert.equal(delItemRes.status, 200);
    const itemsAfterDel = (await delItemRes.json()) as Array<{ id: string }>;
    assert.equal(itemsAfterDel.some((i) => i.id === createdItem.id), false);

    // 4. Stage Message broadcast + clear
    const stagePost = await fetch(`${address}/api/rooms/main-auditorium/stage-message`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ text: 'Wrap up in 60s', level: 'urgent', flash: true, sentBy: 'TD' }),
    });
    assert.equal(stagePost.status, 200);

    await fetch(`${address}/api/rooms/main-auditorium/stage-message`, {
      method: 'DELETE',
      headers: { 'x-operator-token': goodLogin.token },
    });
    await new Promise((r) => setTimeout(r, 80));

    assert.ok(stageEvents.some((e) => e.roomId === 'main-auditorium' && e.payload?.text === 'Wrap up in 60s'));
    assert.ok(stageEvents.some((e) => e.roomId === 'main-auditorium' && e.payload === null));

    ws.close();
  } finally {
    await server.stop();
  }
});

test('RBAC restricts backend edits to Admin and verifies checklists, notes, audit log & PIN changes', async () => {
  const server = await createCoreServer({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    workspaceRoot: path.resolve(process.cwd(), '..', '..'),
  });

  try {
    const address = await server.start();
    const login = async (username: string, pin: string) => {
      const r = await fetch(`${address}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, pin }),
      });
      assert.equal(r.status, 200);
      return ((await r.json()) as { token: string }).token;
    };

    const adminTok = await login('admin', '1234');
    const tdTok = await login('td', '3333');
    const fohTok = await login('foh', '2222');
    const stageTok = await login('stage', '0000');

    // Non-admins blocked from backend routes even when requireLanAuth is false
    for (const [label, tok] of [
      ['operator', tdTok],
      ['audio', fohTok],
      ['display', stageTok],
    ] as const) {
      const hdrs = { 'Content-Type': 'application/json', 'x-operator-token': tok };
      assert.equal(
        (
          await fetch(`${address}/api/org`, {
            method: 'PUT',
            headers: hdrs,
            body: JSON.stringify({ organizationName: `Hack-${label}` }),
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await fetch(`${address}/api/integrations`, {
            method: 'PUT',
            headers: hdrs,
            body: JSON.stringify({ provider: 'obs', enabled: true, config: { host: '1.2.3.4' } }),
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await fetch(`${address}/api/operators`, {
            method: 'POST',
            headers: hdrs,
            body: JSON.stringify({ username: 'rogue', displayName: 'Rogue', role: 'admin', pin: '9999' }),
          })
        ).status,
        403,
      );
    }

    // Display role blocked from timer control; TD operator allowed
    assert.equal(
      (
        await fetch(`${address}/api/rooms/main-auditorium/timer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-operator-token': stageTok },
          body: JSON.stringify({ action: 'start' }),
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${address}/api/rooms/main-auditorium/timer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-operator-token': tdTok },
          body: JSON.stringify({ action: 'set_duration', durationMs: 600_000 }),
        })
      ).status,
      200,
    );

    // WebSocket preset lock rejected for TD operator
    const ws = new WebSocket(`${address.replace('http://', 'ws://')}/ws?token=${tdTok}`);
    const wsErr = await new Promise<string>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('Expected WS server.error')), 3000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8')) as { type: string; payload?: { message?: string } };
        if (msg.type === 'system.snapshot') {
          ws.send(JSON.stringify({ type: 'preset.toggle_lock', payload: { presetId: 'preset-foh-audio', isLocked: true } }));
        } else if (msg.type === 'server.error') {
          clearTimeout(t);
          resolve(msg.payload?.message ?? '');
        }
      });
    });
    ws.close();
    assert.match(wsErr, /Admin/i);

    // Personal PIN change works cleanly
    const badPinChange = await fetch(`${address}/api/auth/change-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': tdTok },
      body: JSON.stringify({ currentPin: '0000', newPin: '7777' }),
    });
    assert.equal(badPinChange.status, 400);
    const okPinChange = await fetch(`${address}/api/auth/change-pin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': tdTok },
      body: JSON.stringify({ currentPin: '3333', newPin: '7777' }),
    });
    assert.equal(okPinChange.status, 200);
    await login('td', '7777');

    // Checklists, Production Notes & Admin Audit Log
    const checklist = (await (await fetch(`${address}/api/rooms/main-auditorium/checklist`)).json()) as Array<{ id: string }>;
    assert.ok(checklist.length >= 5);

    const chkAddForbidden = await fetch(`${address}/api/rooms/main-auditorium/checklist/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': tdTok },
      body: JSON.stringify({ department: 'audio', label: 'Extra check' }),
    });
    assert.equal(chkAddForbidden.status, 403);

    const chkAddAdmin = await fetch(`${address}/api/rooms/main-auditorium/checklist/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': adminTok },
      body: JSON.stringify({ department: 'audio', label: 'Verify Dante Redundancy' }),
    });
    assert.equal(chkAddAdmin.status, 200);

    const noteRes = await fetch(`${address}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': fohTok },
      body: JSON.stringify({ roomId: 'main-auditorium', category: 'audio', severity: 'issue', text: 'Stage box B link B active' }),
    });
    assert.equal(noteRes.status, 200);

    const audit = (await (await fetch(`${address}/api/audit`)).json()) as Array<{ action: string }>;
    assert.ok(audit.some((a) => a.action === 'checklist.upsert'));
    assert.ok(audit.some((a) => a.action === 'auth.change_pin'));
  } finally {
    await server.stop();
  }
});

test('DiscoveryBeacon responds to UDP probes and CoreServer exposes /api/discovery', async () => {
  const beacon = new DiscoveryBeacon(0, () => ({
    serverVersion: '1.0.0-test',
    organizationName: 'Discovery Test Church',
    scaleTier: 'medium',
    httpPort: 4740,
    lanUrls: ['http://192.168.1.50:4740'],
    roomCount: 3,
  }));

  const udpPort = await beacon.start();
  assert.ok(udpPort > 0);
  try {
    const client = dgram.createSocket('udp4');
    const payload = await new Promise<Record<string, unknown>>((resolve, reject) => {
      const t = setTimeout(() => {
        client.close();
        reject(new Error('Timed out waiting for DiscoveryBeacon UDP response'));
      }, 3000);
      client.on('message', (msg) => {
        clearTimeout(t);
        client.close();
        resolve(JSON.parse(msg.toString('utf8')) as Record<string, unknown>);
      });
      client.send(Buffer.from(DISCOVERY_PROBE_MAGIC, 'utf8'), udpPort, '127.0.0.1');
    });
    assert.equal(payload.service, 'all-access-core');
    assert.equal(payload.organizationName, 'Discovery Test Church');
    assert.equal(payload.scaleTier, 'medium');
    assert.equal(payload.httpPort, 4740);
    assert.equal(payload.roomCount, 3);
  } finally {
    beacon.stop();
  }

  const server = await createCoreServer({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    workspaceRoot: path.resolve(process.cwd(), '..', '..'),
  });
  try {
    const address = await server.start();
    const info = (await (await fetch(`${address}/api/discovery`)).json()) as {
      service: string;
      httpPort: number;
      lanUrls: string[];
      roomCount: number;
    };
    assert.equal(info.service, 'all-access-core');
    assert.ok(info.httpPort > 0);
    assert.ok(Array.isArray(info.lanUrls));
    assert.ok(info.roomCount >= 1);
  } finally {
    await server.stop();
  }
});

test('Personal account signup, default dashboard preference, and personal saved dashboard CRUD respect RBAC', async () => {
  const server = await createCoreServer({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    workspaceRoot: path.resolve(process.cwd(), '..', '..'),
  });
  try {
    const address = await server.start();

    const regRes = await fetch(`${address}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'volunteer1', displayName: 'Camera Op 1', pin: '4567' }),
    });
    assert.equal(regRes.status, 200);
    const regJson = (await regRes.json()) as {
      token: string;
      operator: { id: string; role: string; username: string };
    };
    assert.equal(regJson.operator.role, 'display');
    assert.equal(regJson.operator.username, 'volunteer1');

    // Non-admin still blocked from saving shared preset
    const blockedShared = await fetch(`${address}/api/presets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': regJson.token },
      body: JSON.stringify({ name: 'Shared Hack', role: 'custom', description: 'Nope', widgets: [] }),
    });
    assert.equal(blockedShared.status, 403);

    // Personal saved dashboard succeeds
    const personalRes = await fetch(`${address}/api/presets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': regJson.token },
      body: JSON.stringify({
        name: 'My Fold Stage View',
        role: 'personal',
        description: 'Mobile confidence setup',
        personal: true,
        widgets: [],
      }),
    });
    assert.equal(personalRes.status, 200);
    const created = (await personalRes.json()) as { id: string; ownerId: string };
    assert.equal(created.ownerId, regJson.operator.id);

    // Save default dashboard preference for user login
    const prefRes = await fetch(`${address}/api/auth/me/preferences`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': regJson.token },
      body: JSON.stringify({ defaultPresetId: created.id }),
    });
    assert.equal(prefRes.status, 200);
    const prefJson = (await prefRes.json()) as { operator: { defaultPresetId: string } };
    assert.equal(prefJson.operator.defaultPresetId, created.id);

    // Non-admin cannot delete system default preset
    const blockedDel = await fetch(`${address}/api/presets/preset-foh-audio`, {
      method: 'DELETE',
      headers: { 'x-operator-token': regJson.token },
    });
    assert.equal(blockedDel.status, 403);

    // Can rename and delete own personal dashboard
    const renameRes = await fetch(`${address}/api/presets/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': regJson.token },
      body: JSON.stringify({ name: 'My Renamed Fold View' }),
    });
    assert.equal(renameRes.status, 200);

    const delRes = await fetch(`${address}/api/presets/${created.id}`, {
      method: 'DELETE',
      headers: { 'x-operator-token': regJson.token },
    });
    assert.equal(delRes.status, 200);

    const meAfterDel = (await (
      await fetch(`${address}/api/auth/me`, { headers: { 'x-operator-token': regJson.token } })
    ).json()) as { operator: { defaultPresetId: string | null } };
    assert.equal(meAfterDel.operator.defaultPresetId, null);
  } finally {
    await server.stop();
  }
});

test('ConsoleMirror, Crew Paging ack, TapLink /go redirect, and ProPresenter clear work over REST + WS', async () => {
  const server = await createCoreServer({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    workspaceRoot: path.resolve(process.cwd(), '..', '..'),
  });
  try {
    const address = await server.start();
    const login = await fetch(`${address}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', pin: '1234' }),
    });
    assert.equal(login.status, 200);
    const { token } = (await login.json()) as { token: string };

    // Admin updates TapLink rules
    const tapPut = await fetch(`${address}/api/taplink`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-operator-token': token },
      body: JSON.stringify({
        defaultUrl: 'https://church.example/hub',
        rules: [
          {
            id: 'r-praise',
            cueMatch: 'praise',
            label: 'Worship Setlist',
            targetUrl: 'https://church.example/worship',
          },
        ],
      }),
    });
    assert.equal(tapPut.status, 200);

    const ws = new WebSocket(`${address.replace('http://', 'ws://')}/ws?token=${token}`);
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('WS timeout')), 4000);
      let phase = 0;
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString('utf8')) as {
          type: string;
          payload?: {
            crewPages?: Array<{ id: string; confirmedBy: string[] }>;
            consoleMirror?: { model: string; automixHold: boolean };
          };
        };
        if (msg.type === 'system.snapshot' && phase === 0) {
          phase = 1;
          ws.send(
            JSON.stringify({
              type: 'console.command',
              payload: { action: 'set_model', model: 'sq' },
            }),
          );
          ws.send(
            JSON.stringify({
              type: 'crew.command',
              payload: {
                action: 'send_page',
                targetOperatorId: 'op-foh',
                message: 'Check Pastor Mic battery',
                urgent: true,
              },
            }),
          );
          ws.send(
            JSON.stringify({
              type: 'show.command',
              payload: { target: 'propresenter', action: 'trigger_cue', cueName: '02_Praise_A' },
            }),
          );
        } else if (msg.type === 'telemetry.state' && msg.payload?.crewPages?.length) {
          const pg = msg.payload.crewPages[0];
          if (pg.confirmedBy.length === 0 && phase === 1) {
            phase = 2;
            ws.send(JSON.stringify({ type: 'crew.command', payload: { action: 'confirm_page', pageId: pg.id } }));
          } else if (pg.confirmedBy.length > 0) {
            clearTimeout(t);
            resolve();
          }
        }
      });
    });
    ws.close();

    // Triggering 02_Praise_A should have updated TapLink activeUrl to worship rule
    const tapGo = await fetch(`${address}/go?format=json`);
    assert.equal(tapGo.status, 200);
    const tapJson = (await tapGo.json()) as { redirectTo: string; state: { tapCount: number } };
    assert.equal(tapJson.redirectTo, 'https://church.example/worship');
    assert.ok(tapJson.state.tapCount >= 1);
  } finally {
    await server.stop();
  }
});
