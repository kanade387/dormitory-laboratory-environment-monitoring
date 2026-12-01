import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function openStore(path) {
  const db = new DatabaseSync(path);
  try {
    db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  } catch (error) {
    db.close();
    throw error;
  }

  const store = {
    close: () => db.close(),
    saveReading(reading) {
      db.prepare(`INSERT INTO sensor_readings
        (room, sampled_at, temperature_c, humidity_percent, smoke)
        VALUES (?, ?, ?, ?, ?)`).run(reading.room, reading.sampledAt,
        reading.temperatureC, reading.humidityPercent, Number(reading.smoke));
    },
    latestReadings() {
      return db.prepare(`SELECT room, sampled_at AS sampledAt,
        temperature_c AS temperatureC, humidity_percent AS humidityPercent, smoke
        FROM sensor_readings WHERE id IN
        (SELECT MAX(id) FROM sensor_readings GROUP BY room) ORDER BY room`).all()
        .map(row => ({ ...row, smoke: Boolean(row.smoke) }));
    },
    saveAlert(alert) {
      return Number(db.prepare(`INSERT INTO alerts
        (room, triggered_at, reasons_json, notification_status, action_status)
        VALUES (?, ?, ?, 'pending', 'pending')`).run(
        alert.room, alert.triggeredAt, JSON.stringify(alert.reasons)).lastInsertRowid);
    },
    finishAlert(id, notificationStatus, actionStatus) {
      db.prepare('UPDATE alerts SET notification_status = ?, action_status = ? WHERE id = ?')
        .run(notificationStatus, actionStatus, id);
    },
    listAlerts(room) {
      const fields = `id, room, triggered_at AS triggeredAt, reasons_json AS reasons,
        notification_status AS notificationStatus, action_status AS actionStatus`;
      const rows = room
        ? db.prepare(`SELECT ${fields} FROM alerts WHERE room = ? ORDER BY id DESC LIMIT 50`).all(room)
        : db.prepare(`SELECT ${fields} FROM alerts ORDER BY id DESC LIMIT 50`).all();
      return rows.map(row => ({ ...row, reasons: JSON.parse(row.reasons) }));
    },
    seedIfEmpty(readings, alerts) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const { has_data: hasData } = db.prepare(`
          SELECT EXISTS (SELECT 1 FROM sensor_readings)
              OR EXISTS (SELECT 1 FROM alerts) AS has_data
        `).get();

        if (hasData) {
          db.exec('COMMIT');
          return false;
        }

        for (const reading of readings) store.saveReading(reading);
        for (const alert of alerts) {
          const id = store.saveAlert(alert);
          store.finishAlert(id, alert.notificationStatus, alert.actionStatus);
        }
        db.exec('COMMIT');
        return true;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return store;
}
