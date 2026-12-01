export const rooms = ['dorm-101', 'lab-201'];
export const scenarios = ['normal', 'smoke', 'combined'];

export function sample(room, scenario, now = new Date()) {
  return {
    room,
    sampledAt: now.toISOString(),
    temperatureC: scenario === 'combined' ? 38 : 25,
    humidityPercent: scenario === 'combined' ? 83 : 55,
    smoke: scenario === 'smoke',
  };
}

export function createCollector(store, rules, dispatch) {
  const selected = new Map();
  return {
    select(room, scenario) {
      selected.set(room, scenario);
    },
    tick() {
      for (const room of rooms) {
        const reading = sample(room, selected.get(room) ?? 'normal');
        store.saveReading(reading);
        const alert = rules.evaluate(reading);
        if (alert) dispatch(alert);
      }
    },
  };
}
