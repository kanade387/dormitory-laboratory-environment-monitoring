export const rooms = Object.freeze(['dorm-101', 'lab-201']);
const profiles = new Map([
  ['normal', { temperatureC: 25, humidityPercent: 55, smoke: false }],
  ['smoke', { temperatureC: 25, humidityPercent: 55, smoke: true }],
  ['combined', { temperatureC: 38, humidityPercent: 83, smoke: false }],
]);
export const scenarios = Object.freeze([...profiles.keys()]);

export function sample(room, scenario, now = new Date()) {
  const profile = profiles.get(scenario);
  if (!profile) throw new RangeError('Unknown scenario');
  return { room, sampledAt: now.toISOString(), ...profile };
}

export function createCollector(store, rules, dispatch) {
  const selected = new Map();

  function collect(room, scenario, now) {
    const reading = sample(room, scenario, now);
    store.saveReading(reading);
    const alert = rules.evaluate(reading);
    if (alert) dispatch(alert);
  }

  return {
    applyScenario(room, scenario) {
      if (!rooms.includes(room) || !profiles.has(scenario)) {
        throw new RangeError('Unknown room or scenario');
      }
      collect(room, scenario, new Date());
      selected.set(room, scenario);
    },
    tick() {
      const now = new Date();
      for (const room of rooms) {
        collect(room, selected.get(room) ?? 'normal', now);
      }
    },
  };
}
