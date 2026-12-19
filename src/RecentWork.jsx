import React, {useLayoutEffect, useRef, useState} from 'react';
import {dateTicks, lastWeight, recency, weightChart} from './recent-work.js';

function dateLabel(date, includeYear = false) {
  return new Date(date).toLocaleDateString('en-US', {
    timeZone: 'UTC', month: 'short', day: 'numeric',
    year: includeYear ? 'numeric' : undefined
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
    <span>{ambiguous ? 'Last day' : 'Last time'} <strong>{lastWeight(sets, weightUnit(exercise))}</strong></span>
    <time dateTime={latest.date}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <rect x="3" y="5" width="18" height="16" rx="3"/>
        <path d="M7 3v4m10-4v4M3 10h18M7 15h3"/>
      </svg>
      {recency(latest.date, today)}
    </time>
  </p>;
}

function DateAxis({points, today}) {
  const axis = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(axis.current);
    return () => observer.disconnect();
  }, []);
  return <div className="weight-dates" ref={axis}>
    {dateTicks(points, width).map(({date, x, row}) =>
      <time key={date} dateTime={date} style={{left: x + '%', gridRow: row + 1}}>
        {dateLabel(date)}
        {date.slice(0, 4) !== today.slice(0, 4) && <span>{date.slice(0, 4)}</span>}
      </time>)}
  </div>;
}

export function WeightChart({exercise, visits = [], today}) {
  const chart = weightChart(visits);
  if (!chart) return null;
  const {points, ticks} = chart;
  const unit = weightUnit(exercise);
  const description = points.map(p => `${dateLabel(p.date, true)}, ${p.weight} ${unit}`).join('. ');
  return <figure className="weight-chart">
    <figcaption>Heaviest work set with reps · {unit}</figcaption>
    <div className="weight-plot" role="img" aria-label={description}>
      <div className="weight-scale">{ticks.map((tick, i) => <span key={i}>{tick}</span>)}</div>
      <svg width="100%" height={28 * (ticks.length - 1)} overflow="visible">
        {ticks.map((tick, i) => <line key={tick} x2="100%" y1={i * 28} y2={i * 28} stroke="var(--line)"/>)}
        {points.map((p, i) => <line key={i} x1={p.x + '%'} x2={p.x + '%'} y1={p.y + '%'} y2="100%"
          stroke="#bbc3cc" strokeDasharray="3 3"/>)}
        <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">
          <polyline points={points.map(p => `${p.x},${p.y}`).join(' ')} fill="none"
            stroke="var(--blue)" strokeWidth="2.5" vectorEffect="non-scaling-stroke"/>
        </svg>
        {points.map((p, i) => <circle key={i} cx={p.x + '%'} cy={p.y + '%'} r="4"
          fill={i === points.length - 1 ? 'var(--blue)' : 'white'} stroke="var(--blue)" strokeWidth="2"/>)}
      </svg>
      <DateAxis points={points} today={today}/>
    </div>
  </figure>;
}
