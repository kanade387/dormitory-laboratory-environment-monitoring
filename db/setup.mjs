import { mkdirSync } from 'node:fs';
import { openStore } from './store.mjs';

const folder = new URL('../data/', import.meta.url);
mkdirSync(folder, { recursive: true });
const store = openStore(new URL('monitor.sqlite', folder));

try {
  if (!process.argv.includes('--demo')) {
    console.log('SQLite 已初始化：data/monitor.sqlite');
  } else {
    const sampledAt = new Date().toISOString();
    const base = { sampledAt, temperatureC: 25, humidityPercent: 55 };
    const readings = [
      { ...base, room: 'dorm-101', smoke: false },
      { ...base, room: 'lab-201', smoke: true },
    ];
    const alerts = [{
      room: 'lab-201',
      triggeredAt: sampledAt,
      reasons: ['smoke'],
      notificationStatus: 'simulated',
      actionStatus: 'simulated',
    }];
    const inserted = store.seedIfEmpty(readings, alerts);
    console.log(inserted ? '已导入两条演示读数和一条模拟告警。' : '数据库已有记录，已跳过演示数据导入。');
  }
} finally {
  store.close();
}
