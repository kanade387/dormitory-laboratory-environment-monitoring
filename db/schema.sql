CREATE TABLE IF NOT EXISTS sensor_readings (
  id INTEGER PRIMARY KEY,
  room TEXT NOT NULL,
  sampled_at TEXT NOT NULL,
  temperature_c REAL NOT NULL,
  humidity_percent REAL NOT NULL,
  smoke INTEGER NOT NULL CHECK (smoke IN (0, 1))
);
CREATE INDEX IF NOT EXISTS readings_room_latest ON sensor_readings(room, id DESC);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY,
  room TEXT NOT NULL,
  triggered_at TEXT NOT NULL,
  reasons_json TEXT NOT NULL,
  notification_status TEXT NOT NULL,
  action_status TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS alerts_room_latest ON alerts(room, id DESC);
