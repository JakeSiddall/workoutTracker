import React from 'react';
import {lastWeight, recency, weightChart} from './recent-work.js';

function dateLabel(date, today) {
  return new Date(date).toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'short', day: 'numeric',
    year: date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric'
  });
}

function weightUnit(exercise) {
  const basis = {per_hand: ' per hand', added_bodyweight: ' added'};
  return exercise.unit_snapshot + (basis[exercise.load_basis_snapshot] ?? '');
}

export function LastWeight({exercise, visits, today}) {
  if (!visits?.length) return null;
  const latest = visits[0];
  const sameDay = visits.filter(v => v.date === latest.date);
  const ambiguous = sameDay.slice(1).some(v => !v.stamp || v.stamp === latest.stamp);
  const sets = ambiguous ? sameDay.flatMap(v => v.sets) : latest.sets;
  return <p className="last-weight">
    {ambiguous ? 'Last day' : 'Last time'} <strong>{lastWeight(sets, weightUnit(exercise))}</strong>
    {' · '}{recency(latest.date, today)}
  </p>;
}

export function WeightChart({exercise, visits = [], today}) {
  const chart = weightChart(visits);
  if (!chart) return null;
  const {points, ticks} = chart;
  const unit = weightUnit(exercise);
  const description = points.map(p => `${dateLabel(p.date, today)}, ${p.weight} ${unit}`).join('. ');
  return <figure className="weight-chart">
    <figcaption>Heaviest work set with reps · {unit}</figcaption>
    <div className="weight-plot" role="img" aria-label={description}>
      <div className="weight-scale">{ticks.map((tick, i) => <span key={i}>{tick}</span>)}</div>
      <svg width="100%" height="100" overflow="visible">
        {[0, 50, 100].map(y => <line key={y} x2="100%" y1={y} y2={y} stroke="var(--line)"/>)}
        <svg width="100%" height="100" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">
          <polyline points={points.map(p => `${p.x},${p.y}`).join(' ')} fill="none"
            stroke="var(--blue)" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
        </svg>
        {points.map((p, i) => <circle key={i} cx={p.x + '%'} cy={p.y} r="4"
          fill={i === points.length - 1 ? 'var(--blue)' : 'white'} stroke="var(--blue)" strokeWidth="2"/>)}
      </svg>
      <div className="weight-dates">
        <span>{dateLabel(points[0].date, today)}</span>
        <span>{dateLabel(points.at(-1).date, today)}</span>
      </div>
    </div>
  </figure>;
}
