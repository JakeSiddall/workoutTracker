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
  let low = Math.min(...weights);
  let high = Math.max(...weights);
  if (low === high) {
    low = Math.max(0, low - 5);
    high += 5;
  }
  const ticks = [high, (high + low) / 2, low].map(n => Number(n.toFixed(3)));
  return {ticks, points: points.map(p => ({
    ...p, x: 100 * (Date.parse(p.date) - start) / span, y: 100 * (high - p.weight) / (high - low)
  }))};
}
