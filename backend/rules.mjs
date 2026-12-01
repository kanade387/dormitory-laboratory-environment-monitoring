// Demonstration thresholds for simulated readings, in °C and percent.
const defaults = Object.freeze({ hot: 42, combinedHot: 35, combinedHumidity: 80 });

export function createRules(overrides = {}) {
  const { hot, combinedHot, combinedHumidity } = { ...defaults, ...overrides };
  if (!Number.isFinite(hot) || !Number.isFinite(combinedHot)) {
    throw new RangeError('Temperature thresholds must be finite numbers');
  }
  if (!Number.isFinite(combinedHumidity) || combinedHumidity < 0 || combinedHumidity > 100) {
    throw new RangeError('Humidity threshold must be between 0 and 100');
  }

  const activeByRoom = new Map();

  return {
    evaluate(reading, onAlert) {
      const reasons = [];
      if (reading.smoke) reasons.push('smoke');
      if (reading.temperatureC >= hot) reasons.push('high_temperature');
      if (reading.temperatureC >= combinedHot && reading.humidityPercent >= combinedHumidity) {
        reasons.push('heat_and_humidity');
      }

      if (reasons.length === 0) {
        activeByRoom.delete(reading.room);
        return null;
      }

      // A room can report a changed set of reasons before it returns to normal.
      const signature = reasons.join(',');
      if (activeByRoom.get(reading.room) === signature) return null;
      const alert = { room: reading.room, triggeredAt: reading.sampledAt, reasons };
      // Dispatch inserts the alert synchronously and throws if it cannot be saved.
      onAlert?.(alert);
      activeByRoom.set(reading.room, signature);
      return alert;
    },
  };
}
