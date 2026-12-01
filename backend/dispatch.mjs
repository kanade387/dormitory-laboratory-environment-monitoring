import { createHmac } from 'node:crypto';

const reasonLabels = new Map([
  ['smoke', '检测到烟雾'],
  ['high_temperature', '高温'],
  ['heat_and_humidity', '高温高湿'],
]);

export function createDingTalkNotifier({ webhook, secret, send = fetch, now = Date.now }) {
  if (!webhook && !secret) return undefined;

  let endpoint;
  try {
    endpoint = new URL(webhook);
  } catch {
    throw new Error('请配置有效的 DINGTALK_WEBHOOK');
  }
  if (endpoint.origin !== 'https://oapi.dingtalk.com' ||
      endpoint.pathname !== '/robot/send' ||
      endpoint.username || endpoint.password ||
      !endpoint.searchParams.get('access_token')) {
    throw new Error('DINGTALK_WEBHOOK 必须是钉钉自定义机器人的 HTTPS 地址');
  }
  if (!secret) throw new Error('请配置钉钉机器人的 DINGTALK_SECRET');

  return async function notify(alert) {
    const url = new URL(endpoint);
    const timestamp = String(now());
    const signature = createHmac('sha256', secret)
      .update(timestamp + '\n' + secret)
      .digest('base64');
    url.searchParams.set('timestamp', timestamp);
    url.searchParams.set('sign', signature);

    const reasons = alert.reasons.map(reason => reasonLabels.get(reason) ?? reason);
    const content = [
      '环境卫士告警 #' + alert.id,
      '监测点：' + alert.room,
      '触发时间（UTC）：' + alert.triggeredAt,
      '告警原因：' + reasons.join('、'),
    ].join('\n');
    const response = await send(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ msgtype: 'text', text: { content } }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('钉钉 HTTP 请求失败');
    const result = await response.json();
    if (result?.errcode !== 0) throw new Error('钉钉机器人拒绝消息');
  };
}

export function createDispatcher(store, notify) {
  return function dispatch(alert) {
    const id = store.saveAlert(alert);
    if (!notify) {
      store.finishAlert(id, 'simulated', 'simulated');
      return;
    }

    store.finishAlert(id, 'pending', 'simulated');
    // Sampling and the scenario API continue while the external request runs.
    return Promise.resolve()
      .then(() => notify({ ...alert, id }))
      .then(
        () => store.finishAlert(id, 'sent', 'simulated'),
        () => store.finishAlert(id, 'failed', 'simulated'),
      )
      .catch(() => console.error('无法保存告警通知结果，告警编号：' + id));
  };
}
