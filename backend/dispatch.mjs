const reasonLabels = new Map([
  ['smoke', '检测到烟雾'],
  ['high_temperature', '高温'],
  ['heat_and_humidity', '高温高湿'],
]);

export function createEmailNotifier({ apiKey, from, to, send = fetch }) {
  if (!apiKey && !from && !to) return undefined;
  if (!apiKey || !from || !to) {
    throw new Error('邮件通知需要同时配置 RESEND_API_KEY、ALERT_EMAIL_FROM 和 ALERT_EMAIL_TO');
  }

  return async function notify(alert) {
    const reasons = alert.reasons.map(reason => reasonLabels.get(reason) ?? reason);
    const text = [
      '监测点：' + alert.room,
      '触发时间（UTC）：' + alert.triggeredAt,
      '告警原因：' + reasons.join('、'),
    ].join('\n');
    const response = await send('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + apiKey,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: '环境卫士告警 #' + alert.id,
        text,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('邮件 API 请求失败');
    const result = await response.json();
    if (typeof result?.id !== 'string' || !result.id) {
      throw new Error('邮件 API 未返回消息编号');
    }
  };
}

export function createDispatcher(store, notify) {
  function recordStatus(id, status) {
    try {
      store.finishAlert(id, status, 'simulated');
    } catch {
      // The alert already exists. A failed status update must not trigger a second insert.
      console.error('无法保存告警通知结果，告警编号：' + id);
    }
  }

  return function dispatch(alert) {
    const id = store.saveAlert(alert);
    if (!notify) {
      recordStatus(id, 'simulated');
      return;
    }

    recordStatus(id, 'pending');
    // Sampling and the scenario API continue while the external request runs.
    return Promise.resolve()
      .then(() => notify({ ...alert, id }))
      .then(
        () => recordStatus(id, 'sent'),
        () => recordStatus(id, 'failed'),
      );
  };
}
