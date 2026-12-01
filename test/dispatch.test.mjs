import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createEmailNotifier, createDispatcher } from '../backend/dispatch.mjs';
import { openStore } from '../db/store.mjs';

const alert = { room: 'lab-201', triggeredAt: '2026-12-01T06:00:00.000Z', reasons: ['smoke'] };
const config = {
  apiKey: 'test-key', from: 'sender@example.com', to: 'recipient@example.com',
};

test('email API receives alert content and records acceptance', async t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const notify = createEmailNotifier({
    ...config,
    async send(url, options) {
      const body = JSON.parse(options.body);
      assert.equal(url, 'https://api.resend.com/emails');
      assert.equal(options.headers.Authorization, 'Bearer test-key');
      assert.equal(body.from, config.from);
      assert.deepEqual(body.to, [config.to]);
      assert.match(body.subject, /#1$/);
      assert.equal(options.method, 'POST');
      assert.equal(options.redirect, 'error');
      assert.match(body.text, /lab-201[\s\S]+检测到烟雾/);
      return Response.json({ id: 'message-id' });
    },
  });

  const done = createDispatcher(store, notify)(alert);
  assert.equal(store.listAlerts('lab-201')[0].notificationStatus, 'pending');
  await done;
  assert.deepEqual(store.listAlerts('lab-201')[0], {
    id: 1, ...alert, notificationStatus: 'sent', actionStatus: 'simulated',
  });
  assert.deepEqual(store.listAlerts('dorm-101'), []);
});

test('email HTTP errors, missing message ID and network failure stay in history', async t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const failures = [
    async () => new Response(null, { status: 503 }),
    async () => Response.json({ error: 'missing message ID' }),
    async () => { throw new Error('network unavailable'); },
  ];
  for (const send of failures) {
    await createDispatcher(store, createEmailNotifier({ ...config, send }))(alert);
  }

  const rows = store.listAlerts();
  assert.deepEqual(rows.map(row => row.id), [3, 2, 1]);
  assert.ok(rows.every(row => row.notificationStatus === 'failed' && row.actionStatus === 'simulated'));
});

test('simulation is default and incomplete configuration is rejected', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  createDispatcher(store, createEmailNotifier({}))(alert);
  assert.equal(store.listAlerts()[0].notificationStatus, 'simulated');
  assert.throws(() => createEmailNotifier({ apiKey: config.apiKey }), /ALERT_EMAIL_TO/);
});
