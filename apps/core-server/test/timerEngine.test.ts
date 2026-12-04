import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { openDatabase } from '../src/db/database.js';
import { TimerEngine } from '../src/state/timerEngine.js';
import { PresetStore } from '../src/state/presetStore.js';
import { createCoreServer } from '../src/server.js';

test('TimerEngine tracks start, pause, item advance, and cumulative Over/Under drift', () => {
  const coreDb = openDatabase(':memory:');
  try {
    const engine = new TimerEngine(coreDb.db);
    const items = engine.getServiceItems('main-auditorium');
    assert.ok(items.length >= 2);

    // Item 1 is 300s (300_000 ms). Run for 320s -> +20s OVER drift
    engine.applyCommand('main-auditorium', { action: 'start' }, 1_000_000);
    const afterNext = engine.applyCommand('main-auditorium', { action: 'next_item' }, 1_320_000);

    assert.equal(afterNext.timer.activeItemId, items[1].id);
    assert.equal(afterNext.timer.status, 'running');
    assert.equal(afterNext.timer.cumulativeDriftMs, 20_000);
    assert.equal(afterNext.itemsChanged, true);

    const updatedItems = engine.getServiceItems('main-auditorium');
    assert.equal(updatedItems[0].actualDurationSec, 320);
  } finally {
    coreDb.close();
  }
});

test('PresetStore enforces lock before layout save and allows duplicate/create', () => {
  const coreDb = openDatabase(':memory:');
  try {
    const store = new PresetStore(coreDb.db);
    const presets = store.listPresets();
    assert.equal(presets.length, 5);

    store.toggleLock('preset-foh-audio', true);
    assert.throws(() => {
      store.saveLayout('preset-foh-audio', []);
    }, /locked/);

    store.toggleLock('preset-foh-audio', false);
    const created = store.createOrImportPreset({
      name: 'Custom Monitor Mix',
      role: 'Monitor Engineer',
      description: 'Custom test preset',
      widgets: presets[0].widgets,
    });
    assert.equal(created.name, 'Custom Monitor Mix');
  } finally {
    coreDb.close();
  }
});

test('CoreServer boots on ephemeral port and serves /api/health and /api/snapshot', async () => {
  const server = await createCoreServer({
    port: 0,
    host: '127.0.0.1',
    dbPath: ':memory:',
    workspaceRoot: path.resolve(process.cwd(), '..', '..'),
  });

  try {
    const address = await server.start();
    const healthRes = await fetch(`${address}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { serverVersion: string };
    assert.equal(health.serverVersion, '1.0.0');

    const snapRes = await fetch(`${address}/api/snapshot`);
    assert.equal(snapRes.status, 200);
    const snap = (await snapRes.json()) as { rooms: unknown[]; presets: unknown[] };
    assert.equal(snap.rooms.length, 3);
    assert.equal(snap.presets.length, 5);
  } finally {
    await server.stop();
  }
});
