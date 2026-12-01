// Demonstration thresholds for simulated readings.
const defaults = { hot: 42, combinedHot: 35, combinedHumidity: 80 };

export function createRules(thresholds = defaults) {
  const active = new Map();

  return {
    evaluate(reading) {
      const reasons = [];
      if (reading.smoke) reasons.push('smoke');
      if (reading.temperatureC >= thresholds.hot) reasons.push('high_temperature');
      if (reading.temperatureC >= thresholds.combinedHot &&
          reading.humidityPercent >= thresholds.combinedHumidity) {
        reasons.push('heat_and_humidity');
      }

      const signature = reasons.join(',');
      if (!signature) {
        active.delete(reading.room);
        return null;
      }
      if (active.get(reading.room) === signature) return null;
      active.set(reading.room, signature);

      return { room: reading.room, triggeredAt: reading.sampledAt, reasons };
    },
  };
}
