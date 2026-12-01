import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { openStore } from '../db/store.mjs';

const sampledAt = '2026-12-01T06:00:00.000Z';
const dorm = { room: 'dorm-101', sampledAt, temperatureC: 25, humidityPercent: 55, smoke: false };
const lab = { ...dorm, room: 'lab-201', smoke: true };
const alert = { room: lab.room, triggeredAt: sampledAt, reasons: ['smoke'] };
const demoAlert = { ...alert, notificationStatus: 'simulated', actionStatus: 'simulated' };

test('empty file initializes and data survives reopening', t => {
  const folder = mkdtempSync(join(tmpdir(), 'environment-db-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, 'monitor.sqlite');
  const first = openStore(path);
  try {
    assert.deepEqual(first.latestReadings(), []);
    assert.deepEqual(first.listAlerts(), []);
    first.saveReading(dorm);
    first.saveReading({ ...lab, smoke: false });
    first.saveReading(lab);
    const id = first.saveAlert(alert);
    assert.equal(first.listAlerts()[0].notificationStatus, 'pending');
    first.finishAlert(id, 'failed', 'simulated');
  } finally {
    first.close();
  }

  const second = openStore(path);
  try {
    assert.deepEqual(second.latestReadings(), [dorm, lab]);
    assert.deepEqual(second.listAlerts('lab-201'), [
      { id: 1, ...alert, notificationStatus: 'failed', actionStatus: 'simulated' },
    ]);
    assert.deepEqual(second.listAlerts('dorm-101'), []);
  } finally {
    second.close();
  }
});

test('history keeps the newest 50 results after applying the room filter', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const labId = store.saveAlert(alert);
  for (let index = 0; index < 51; index++) {
    store.saveAlert({ ...alert, room: dorm.room });
  }
  const all = store.listAlerts();
  assert.deepEqual(all.map(row => row.id), Array.from({ length: 50 }, (_, i) => 52 - i));
  assert.deepEqual(store.listAlerts(lab.room).map(row => row.id), [labId]);
});

test('demo import is atomic and skips databases with existing rows', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  assert.throws(() => store.seedIfEmpty([dorm, lab], [{ ...demoAlert, actionStatus: null }]));
  assert.deepEqual(store.latestReadings(), []);
  assert.deepEqual(store.listAlerts(), []);

  assert.equal(store.seedIfEmpty([dorm, lab], [demoAlert]), true);
  assert.equal(store.seedIfEmpty([dorm, lab], [demoAlert]), false);
  assert.deepEqual(store.latestReadings(), [dorm, lab]);
  assert.deepEqual(store.listAlerts(), [{ id: 1, ...demoAlert }]);

  const existing = openStore(':memory:');
  t.after(() => existing.close());
  existing.saveReading(dorm);
  assert.equal(existing.seedIfEmpty([dorm, lab], [demoAlert]), false);
  assert.deepEqual(existing.latestReadings(), [dorm]);
  assert.deepEqual(existing.listAlerts(), []);
});
