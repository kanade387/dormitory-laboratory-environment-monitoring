import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../db/store.mjs';
import { createCollector } from '../backend/collect.mjs';
import { createRules } from '../backend/rules.mjs';
import { createDispatcher } from '../backend/dispatch.mjs';

test('采集、组合规则、重复告警抑制和恢复后重新告警', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const collector = createCollector(store, createRules(), createDispatcher(store));
  const room = 'lab-201';

  collector.tick();
  assert.equal(store.latestReadings().length, 2);
  assert.equal(store.listAlerts().length, 0);

  collector.applyScenario(room, 'combined');
  assert.equal(store.latestReadings().find(reading => reading.room === room).temperatureC, 38);
  collector.tick();
  assert.equal(store.listAlerts(room).length, 1);
  assert.deepEqual(store.listAlerts(room)[0].reasons, ['heat_and_humidity']);
  assert.equal(store.listAlerts(room)[0].notificationStatus, 'simulated');
  assert.equal(store.listAlerts('dorm-101').length, 0);

  collector.applyScenario(room, 'normal');
  collector.applyScenario(room, 'smoke');
  assert.equal(store.listAlerts(room).length, 2);
  assert.deepEqual(store.listAlerts(room)[0].reasons, ['smoke']);
});

test('scenario changes sample only the selected room and persist across ticks', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const writtenRooms = [];
  const collector = createCollector({
    saveReading(reading) {
      writtenRooms.push(reading.room);
      store.saveReading(reading);
    },
  }, createRules(), createDispatcher(store));
  collector.tick();
  const [dorm, lab] = store.latestReadings();
  assert.equal(dorm.sampledAt, lab.sampledAt);

  collector.applyScenario('lab-201', 'smoke');
  assert.deepEqual(writtenRooms, ['dorm-101', 'lab-201', 'lab-201']);
  const [latestDorm, latestLab] = store.latestReadings();
  assert.deepEqual(latestDorm, dorm);
  assert.equal(latestLab.smoke, true);
  assert.throws(() => collector.applyScenario('lab-201', 'unknown'), RangeError);
  assert.throws(() => collector.applyScenario('unknown', 'smoke'), RangeError);
  collector.tick();
  assert.deepEqual(store.latestReadings().map(reading => reading.smoke), [false, true]);
  assert.equal(store.listAlerts('lab-201').length, 1);
});

test('retries the same abnormal scenario after an alert insert fails', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const saveAlert = store.saveAlert;
  const rejectedInsert = t.mock.method(store, 'saveAlert', alert =>
    saveAlert({ ...alert, room: null }));
  const collector = createCollector(store, createRules(), createDispatcher(store));
  const room = 'lab-201';
  collector.tick();

  assert.throws(() => collector.applyScenario(room, 'smoke'), /NOT NULL constraint failed/);
  assert.equal(store.latestReadings().find(reading => reading.room === room).smoke, true);
  assert.deepEqual(store.listAlerts(room), []);

  rejectedInsert.mock.restore();
  collector.applyScenario(room, 'smoke');
  collector.tick();
  assert.deepEqual(store.listAlerts(room).map(alert => alert.reasons), [['smoke']]);
});

test('a status update failure does not duplicate an already persisted alert', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const finishAlert = t.mock.method(store, 'finishAlert', () => {
    throw new Error('Cannot update notification status');
  });
  const logError = t.mock.method(console, 'error', () => {});
  const collector = createCollector(store, createRules(), createDispatcher(store));
  const room = 'lab-201';

  collector.applyScenario(room, 'smoke');
  assert.equal(store.listAlerts(room)[0].notificationStatus, 'pending');
  assert.equal(logError.mock.callCount(), 1);
  finishAlert.mock.restore();

  collector.applyScenario(room, 'smoke');
  collector.tick();
  assert.equal(store.listAlerts(room).length, 1);
});
