import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import http from 'node:http';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const project = new URL('../', import.meta.url);
const fixtureFlag = '--run-integration-fixture';

function runNode(folder, args) {
  const env = { ...process.env };
  for (const key of ['RESEND_API_KEY', 'ALERT_EMAIL_FROM', 'ALERT_EMAIL_TO']) delete env[key];
  const result = spawnSync(process.execPath, args, { cwd: folder, env, encoding: 'utf8', timeout: 15_000 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}

async function verifyFixture(folder) {
  let handle;
  let tick;
  const originalCreateServer = http.createServer;
  const originalSetInterval = globalThis.setInterval;
  http.createServer = callback => {
    handle = callback;
    return { listen() {} };
  };
  syncBuiltinESMExports();
  globalThis.setInterval = (callback, delay) => {
    assert.equal(delay, 5000);
    tick = callback;
  };

  try {
    await import(pathToFileURL(join(folder, 'server.mjs')));
  } finally {
    http.createServer = originalCreateServer;
    syncBuiltinESMExports();
    globalThis.setInterval = originalSetInterval;
  }

  function request(method, url, expected = 200) {
    const headers = new Map();
    let body;
    handle({ method, url }, {
      setHeader(key, value) { headers.set(key.toLowerCase(), value); },
      writeHead(status, extra = {}) {
        assert.equal(status, expected, method + ' ' + url);
        for (const [key, value] of Object.entries(extra)) headers.set(key.toLowerCase(), value);
      },
      end(value) { body = value.toString(); },
    });
    const type = headers.get('content-type');
    return { headers, body: type.startsWith('application/json') ? JSON.parse(body) : body };
  }

  assert.match(request('GET', '/').body, /<h1>实时监控<\/h1>/);
  assert.match(request('GET', '/alerts').body, /<h1>告警记录<\/h1>/);
  const latest = () => request('GET', '/api/readings/latest');
  const history = (room = 'lab-201') => request('GET', '/api/alerts?room=' + room);
  const apply = scenario => request('POST', '/api/demo/scenario?room=lab-201&scenario=' + scenario);
  const initial = latest();
  assert.equal(initial.headers.get('cache-control'), 'no-store');
  assert.deepEqual(initial.body.items.map(row => row.room), ['dorm-101', 'lab-201']);
  const [dorm, lab] = initial.body.items;
  assert.equal(lab.smoke, false);

  const seeded = history().body.items;
  assert.equal(seeded.length, 1);
  assert.deepEqual(seeded[0].reasons, ['smoke']);
  assert.deepEqual(apply('smoke').body, { room: 'lab-201', scenario: 'smoke' });
  const [dormAfter, labAfter] = latest().body.items;
  assert.deepEqual(dormAfter, dorm);
  assert.equal(labAfter.smoke, true);

  const historyResponse = history();
  assert.equal(historyResponse.headers.get('cache-control'), 'no-store');
  assert.equal(historyResponse.body.items.length, 2);
  const [alert] = historyResponse.body.items;
  assert.deepEqual(alert.reasons, ['smoke']);
  assert.equal(alert.triggeredAt, labAfter.sampledAt);
  assert.equal(alert.notificationStatus, 'simulated');
  assert.equal(alert.actionStatus, 'simulated');

  tick();
  apply('smoke');
  assert.equal(history().body.items.length, 2);
  apply('normal');
  assert.equal(latest().body.items[1].smoke, false);
  apply('smoke');
  assert.equal(history().body.items.length, 3);
  apply('combined');
  assert.equal(latest().body.items[1].temperatureC, 38);
  assert.equal(latest().body.items[1].humidityPercent, 83);
  assert.deepEqual(history().body.items[0].reasons, ['heat_and_humidity']);
  assert.deepEqual(history('dorm-101').body.items, []);
  assert.equal(request('GET', '/api/alerts').body.items.length, 4);
  request('GET', '/api/alerts?room=unknown', 400);
  request('POST', '/api/demo/scenario?room=lab-201&scenario=unknown', 400);
  request('GET', '/missing', 404);
  assert.equal(history().body.items.length, 4);
}

if (process.argv[2] === fixtureFlag) {
  await verifyFixture(process.cwd());
} else {
  test('clean SQLite setup and application alert workflow', t => {
    const folder = mkdtempSync(join(tmpdir(), 'environment-integration-'));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    for (const name of ['server.mjs', 'package.json', 'backend', 'db', 'frontend']) {
      cpSync(new URL(name, project), join(folder, name), { recursive: true });
    }

    assert.match(runNode(folder, ['db/setup.mjs']), /已初始化/);
    assert.match(runNode(folder, ['db/setup.mjs', '--demo']), /已导入/);
    assert.match(runNode(folder, ['db/setup.mjs', '--demo']), /已跳过/);
    runNode(folder, [fileURLToPath(import.meta.url), fixtureFlag]);
  });
}
