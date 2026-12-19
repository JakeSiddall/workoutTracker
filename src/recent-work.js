const day = 86_400_000;

export function recency(date, today) {
  const days = (Date.parse(today) - Date.parse(date)) / day;
  return days === 0 ? 'Earlier today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}

function liftedLoads(sets) {
  return sets.filter(s => s.reps > 0 && s.load != null).map(s => s.load);
}

export function lastWeight(sets, unit) {
  const loads = liftedLoads(sets);
  if (!loads.length) {
    if (sets.every(s => s.reps === 0)) return '0 reps';
    return 'Incomplete data';
  }
  const low = Math.min(...loads);
  const high = Math.max(...loads);
  return `${low === high ? high : low + '–' + high} ${unit}`;
}

// Keep the grid evenly spaced and prefer round weight increments.
function weightTicks(low, high) {
  const target = (high - low) / 4 || 2.5;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step = [1, 2, 2.5, 5, 10].map(n => n * magnitude)
    .reduce((best, n) => Math.abs(target - n) < Math.abs(target - best) ? n : best);
  const bottom = Math.max(0, Math.min(Math.floor(low / step), Math.round((low + high) / (2 * step)) - 2));
  const top = Math.max(bottom + 4, Math.ceil(high / step));
  return Array.from({length: top - bottom + 1}, (_, i) => Number(((top - i) * step).toPrecision(12)));
}

// Only move labels vertically. Two workouts on one day share a tick.
export function dateTicks(points, width) {
  const rows = [];
  const ticks = [];
  for (const {date, x} of points) {
    if (ticks.at(-1)?.date === date) continue;
    const position = x * width / 100;
    let row = rows.findIndex(previous => position - previous >= 46);
    if (row === -1) row = rows.length;
    rows[row] = position;
    ticks.push({date, x, row});
  }
  return ticks;
}

export function weightChart(visits) {
  const points = [];
  for (const {date, sets} of visits.toReversed()) {
    const loads = liftedLoads(sets);
    if (loads.length) points.push({date, weight: Math.max(...loads)});
  }
  if (points.length < 2 || points[0].date === points.at(-1).date) return null;

  const start = Date.parse(points[0].date);
  const span = Date.parse(points.at(-1).date) - start;
  const weights = points.map(p => p.weight);
  const ticks = weightTicks(Math.min(...weights), Math.max(...weights));
  const high = ticks[0];
  const low = ticks.at(-1);
  return {ticks, points: points.map(p => ({
    ...p, x: 100 * (Date.parse(p.date) - start) / span, y: 100 * (high - p.weight) / (high - low)
  }))};
}
