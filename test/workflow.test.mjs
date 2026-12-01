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

  collector.select(room, 'combined');
  collector.tick();
  assert.equal(store.latestReadings().find(reading => reading.room === room).temperatureC, 38);
  collector.tick();
  assert.equal(store.listAlerts(room).length, 1);
  assert.deepEqual(store.listAlerts(room)[0].reasons, ['heat_and_humidity']);
  assert.equal(store.listAlerts(room)[0].notificationStatus, 'simulated');
  assert.equal(store.listAlerts('dorm-101').length, 0);

  collector.select(room, 'normal');
  collector.tick();
  collector.select(room, 'smoke');
  collector.tick();
  assert.equal(store.listAlerts(room).length, 2);
  assert.deepEqual(store.listAlerts(room)[0].reasons, ['smoke']);
});
