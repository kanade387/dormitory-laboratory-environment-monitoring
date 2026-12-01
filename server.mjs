import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { createCollector, rooms, scenarios } from './backend/collect.mjs';
import { createRules } from './backend/rules.mjs';
import { createEmailNotifier, createDispatcher } from './backend/dispatch.mjs';
import { openStore } from './db/store.mjs';

const notify = createEmailNotifier({
  apiKey: process.env.RESEND_API_KEY,
  from: process.env.ALERT_EMAIL_FROM,
  to: process.env.ALERT_EMAIL_TO,
});
mkdirSync(new URL('./data/', import.meta.url), { recursive: true });
const store = openStore(new URL('./data/monitor.sqlite', import.meta.url));
const collector = createCollector(store, createRules(), createDispatcher(store, notify));
const pages = new Map([
  ['/', 'monitor.html'],
  ['/alerts', 'alerts.html'],
]);

function json(response, status, data) {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

collector.tick();
setInterval(() => {
  try {
    collector.tick();
  } catch (error) {
    console.error('Scheduled collection failed:', error);
  }
}, 5000);

createServer((request, response) => {
  try {
    const { pathname, searchParams } = new URL(request.url, 'http://localhost');
    if (request.method === 'GET' && pages.has(pathname)) {
      const page = readFileSync(new URL(`./frontend/${pages.get(pathname)}`, import.meta.url));
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(page);
      return;
    }
    if (request.method === 'GET' && pathname === '/api/readings/latest') {
      response.setHeader('Cache-Control', 'no-store');
      return json(response, 200, { items: store.latestReadings() });
    }
    if (request.method === 'GET' && pathname === '/api/alerts') {
      const room = searchParams.get('room');
      if (room !== null && !rooms.includes(room)) {
        return json(response, 400, { error: 'Unknown room' });
      }
      response.setHeader('Cache-Control', 'no-store');
      return json(response, 200, { items: store.listAlerts(room) });
    }
    if (request.method === 'POST' && pathname === '/api/demo/scenario') {
      const room = searchParams.get('room');
      const scenario = searchParams.get('scenario');
      if (!rooms.includes(room) || !scenarios.includes(scenario)) {
        return json(response, 400, { error: 'Unknown room or scenario' });
      }
      collector.applyScenario(room, scenario);
      return json(response, 200, { room, scenario });
    }
    return json(response, 404, { error: 'Not found' });
  } catch (error) {
    console.error(error);
    return json(response, 500, { error: 'Internal server error' });
  }
}).listen(process.env.PORT ?? 3000, '127.0.0.1', function () {
  console.log(`http://127.0.0.1:${this.address().port}`);
});
