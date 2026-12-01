import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRules } from '../backend/rules.mjs';

const normal = {
  room: 'lab-201',
  sampledAt: '2026-12-01T06:00:00.000Z',
  temperatureC: 25,
  humidityPercent: 55,
  smoke: false,
};

test('default rules use inclusive boundaries and require both values for the combined rule', () => {
  const cases = [
    [{ temperatureC: 41.9 }, []],
    [{ temperatureC: 42 }, ['high_temperature']],
    [{ temperatureC: 34.9, humidityPercent: 80 }, []],
    [{ temperatureC: 35, humidityPercent: 79.9 }, []],
    [{ temperatureC: 35, humidityPercent: 80 }, ['heat_and_humidity']],
    [{ smoke: true }, ['smoke']],
    [{ temperatureC: 42, humidityPercent: 80, smoke: true },
      ['smoke', 'high_temperature', 'heat_and_humidity']],
  ];
  for (const [input, reasons] of cases) {
    const event = createRules().evaluate({ ...normal, ...input });
    assert.deepEqual(event, reasons.length
      ? { room: normal.room, triggeredAt: normal.sampledAt, reasons }
      : null);
  }
});

test('deduplication is room-specific and resets after normal readings', () => {
  const rules = createRules();
  const smoke = { ...normal, smoke: true };
  const dormSmoke = { ...smoke, room: 'dorm-101' };
  const nextSample = '2026-12-01T06:00:05.000Z';

  assert.equal(rules.evaluate(normal), null);
  assert.deepEqual(rules.evaluate(smoke).reasons, ['smoke']);
  assert.equal(rules.evaluate({ ...smoke, sampledAt: nextSample }), null);
  assert.deepEqual(rules.evaluate(dormSmoke).reasons, ['smoke']);

  const combined = { ...normal, temperatureC: 35, humidityPercent: 80 };
  assert.deepEqual(rules.evaluate(combined).reasons, ['heat_and_humidity']);
  assert.equal(rules.evaluate(combined), null);
  assert.equal(rules.evaluate(normal), null);
  assert.equal(rules.evaluate(dormSmoke), null);
  assert.deepEqual(rules.evaluate({ ...smoke, sampledAt: nextSample }), {
    room: normal.room, triggeredAt: nextSample, reasons: ['smoke'],
  });
});

test('overrides can set one threshold while keeping other defaults', () => {
  const overrides = { hot: 40 };
  const rules = createRules(overrides);
  overrides.hot = 50;
  assert.deepEqual(rules.evaluate({ ...normal, temperatureC: 40 }).reasons, ['high_temperature']);
  assert.deepEqual(rules.evaluate({ ...normal, temperatureC: 35, humidityPercent: 80 }).reasons,
    ['heat_and_humidity']);
  assert.throws(() => createRules({ hot: '42' }), RangeError);
  assert.throws(() => createRules({ combinedHot: Infinity }), RangeError);
  assert.throws(() => createRules({ combinedHumidity: 101 }), RangeError);
  assert.throws(() => createRules({ combinedHumidity: -1 }), RangeError);
});
