import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { encodeOscPacket, decodeOscPacket } from '../src/automation/oscEngine.js';
import { ProPresenterClient } from '../src/integrations/proPresenterClient.js';
import { NdiDiscovery, buildMdnsPtrQuery } from '../src/integrations/ndiDiscovery.js';
import { PcoService } from '../src/integrations/pcoService.js';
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

    const roomRes = await fetch(`${address}/api/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Youth Room', campus: 'North', color: '#f59e0b' }),
    });
    assert.equal(roomRes.status, 200);

    const testOsc = (await (
      await fetch(`${address}/api/integrations/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'osc',
          config: { targetHost: '127.0.0.1', targetPort: 9000 },
        }),
      })
    ).json()) as { ok: boolean };
    assert.equal(testOsc.ok, true);

    await fetch(`${address}/api/setup/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: true }),
    });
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
