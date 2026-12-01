import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { createDingTalkNotifier, createDispatcher } from '../backend/dispatch.mjs';
import { openStore } from '../db/store.mjs';

const alert = { room: 'lab-201', triggeredAt: '2026-12-01T06:00:00.000Z', reasons: ['smoke'] };
const webhook = 'https://oapi.dingtalk.com/robot/send?access_token=test-token';
const secret = 'test-secret';
const now = () => 1796104800000;

test('DingTalk sends signed alert content and records success', async t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const notify = createDingTalkNotifier({
    webhook, secret, now,
    async send(url, options) {
      const body = JSON.parse(options.body);
      const timestamp = url.searchParams.get('timestamp');
      assert.equal(timestamp, String(now()));
      assert.equal(url.searchParams.get('access_token'), 'test-token');
      assert.equal(url.searchParams.get('sign'),
        createHmac('sha256', secret).update(timestamp + '\n' + secret).digest('base64'));
      assert.equal(options.method, 'POST');
      assert.equal(options.redirect, 'error');
      assert.equal(body.msgtype, 'text');
      assert.match(body.text.content, /lab-201[\s\S]+检测到烟雾/);
      return Response.json({ errcode: 0 });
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

test('DingTalk HTTP errors, API rejection and network failure stay in history', async t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const failures = [
    async () => new Response(null, { status: 503 }),
    async () => Response.json({ errcode: 310000 }),
    async () => { throw new Error('network unavailable'); },
  ];
  for (const send of failures) {
    await createDispatcher(store, createDingTalkNotifier({ webhook, secret, send }))(alert);
  }

  const rows = store.listAlerts();
  assert.deepEqual(rows.map(row => row.id), [3, 2, 1]);
  assert.ok(rows.every(row => row.notificationStatus === 'failed' && row.actionStatus === 'simulated'));
});

test('simulation is default and incomplete or foreign endpoint configuration is rejected', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  createDispatcher(store, createDingTalkNotifier({}))(alert);
  assert.equal(store.listAlerts()[0].notificationStatus, 'simulated');
  assert.throws(() => createDingTalkNotifier({ webhook }), /DINGTALK_SECRET/);
  assert.throws(() => createDingTalkNotifier({ webhook: 'https://example.com/robot/send', secret }), /HTTPS/);
});
