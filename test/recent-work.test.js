import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openDatabase, createSession, getSession, logSet, correctSet, completeSession,
  cancelSession, resolveExercise} from '../server/db.js';
import {dateTicks, lastWeight, recency, weightChart} from '../src/recent-work.js';

const request = s => ({requestId: randomUUID(), revision: s?.revision});
const start = (db, performedDate, templateId = 'strength-a') =>
  createSession(db, {...request(), performedDate, templateId, timezone: 'UTC'});

function fixture(t) {
  const db = openDatabase(':memory:', {clock: () => new Date('2026-09-29T12:00:00Z')});
  t.after(() => db.close());
  return db;
}

function bench(db, date, loads, finish = completeSession) {
  let s = start(db, date);
  const sets = s.exercises[0].sets;
  s = logSet(db, s.id, sets[0].id, {...request(s), actualLoad: 45, actualReps: 8});
  for (const [i, actualLoad] of loads.entries()) {
    const set = sets.find(row => row.prescribed_set_ordinal === i + 1);
    s = logSet(db, s.id, set.id, {...request(s), actualLoad, actualReps: 6 - i});
  }
  return finish(db, s.id, request(s));
}

test('five previous visits by performed date, with ordered work actuals only', t => {
  const db = fixture(t);
  for (const d of ['04','02','06','01','03','05']) bench(db, '2026-10-' + d, [120, 125]);
  bench(db, '2026-10-07', []); // warm-up only
  bench(db, '2026-10-08', [160], cancelSession);
  bench(db, '2026-11-01', [155]); // future
  const s = start(db, '2026-10-09');
  assert.deepEqual(s.recentWork.map(v => v.date), ['06','05','04','03','02'].map(d => '2026-10-' + d));
  for (const v of s.recentWork) assert.deepEqual(v.sets, [{load:120, reps:6}, {load:125, reps:5}]);
  const work = s.exercises[0].sets.find(row => row.kind === 'work');
  const logged = logSet(db, s.id, work.id, {...request(s), actualLoad:135, actualReps:5});
  assert.deepEqual(logged.recentWork, s.recentWork);
  const advanced = resolveExercise(db, s.id, s.exercises[0].id, request(logged), 'completed');
  assert.deepEqual(advanced.recentWork, []);
});

test('history follows the actual exercise across templates and reflects corrections', t => {
  const db = fixture(t);
  const a = start(db, '2026-10-01');
  const set = a.exercises.find(e => e.exercise_id === 'goblet').sets[0];
  const logged = logSet(db, a.id, set.id, {...request(a), actualLoad:35, actualReps:10});
  const done = completeSession(db, a.id, request(logged));
  const c = start(db, '2026-10-02', 'strength-c');
  assert.deepEqual(c.recentWork, []); // timed holds
  const active = resolveExercise(db, c.id, c.exercises[0].id, request(c), 'skipped');
  assert.deepEqual(active.recentWork[0].sets, [{load:35, reps:10}]);
  correctSet(db, a.id, set.id, {...request(done), actualLoad:37.5, actualReps:8});
  const refreshed = getSession(db, c.id);
  assert.deepEqual(refreshed.recentWork[0].sets, [{load:37.5, reps:8}]);
  assert.equal(refreshed.revision, active.revision);
  assert.equal(refreshed.exercises[1].chosen_target_load, null);
});

test('only comparable snapshots and unambiguously earlier same-day visits qualify', t => {
  const db = fixture(t);
  for (const change of ["unit_snapshot='kg'", "load_basis_snapshot='per_hand'", "record_kind='load_only'"]) {
    const past = bench(db, '2026-09-29', [100]);
    db.prepare('UPDATE session_exercises SET ' + change + ' WHERE id=?').run(past.exercises[0].id);
  }
  const dated = bench(db, '2026-09-30', [115]);
  const dateOnly = db.prepare("UPDATE sessions SET time_precision='date', performed_at_utc=NULL WHERE id=?");
  dateOnly.run(dated.id);
  const unknown = bench(db, '2026-10-01', [120]);
  dateOnly.run(unknown.id);
  const early = bench(db, '2026-10-01', [125]);
  const stamp = db.prepare('UPDATE sessions SET performed_at_utc=? WHERE id=?');
  stamp.run('2026-10-01T10:00:00Z', early.id);
  const s = start(db, '2026-10-01');
  stamp.run('2026-10-01T11:00:00Z', s.id);
  assert.deepEqual(getSession(db, s.id).recentWork.map(v => v.sets[0].load), [125, 115]);
});

test('weight summary and plot distinguish reps, attempts and missing values', () => {
  const mixed = [{load:125, reps:6}, {load:132.5, reps:4}, {load:150, reps:0}, {load:null, reps:5}];
  const visits = [
    {date:'2026-10-11', sets:mixed}, {date:'2026-10-08', sets:[{load:155, reps:0}]},
    {date:'2026-10-03', sets:[{load:125, reps:5}]}, {date:'2026-10-01', sets:[{load:125, reps:5}]}
  ];
  assert.equal(lastWeight(mixed, 'lb'), '125–132.5 lb');
  assert.equal(lastWeight(visits[1].sets, 'lb'), '0 reps');
  assert.equal(lastWeight([{load:null, reps:5}], 'lb'), 'Incomplete data');
  assert.equal(lastWeight(visits[2].sets, 'lb per hand'), '125 lb per hand');
  const {points, ticks} = weightChart(visits);
  assert.deepEqual(ticks, [134, 132, 130, 128, 126, 124]);
  assert.deepEqual(points.map(p => [p.x, p.y, p.weight]),
    [[0, 90, 125], [20, 90, 125], [100, 15, 132.5]]);
  assert.deepEqual(weightChart(visits.slice(2)).points.map(p => p.y), [50, 50]);
  assert.equal(weightChart([]), null);
  assert.equal(weightChart(visits.slice(0, 2)), null);
  assert.equal(weightChart([visits[0], visits[0]]), null);
  assert.equal(recency('2026-10-01', '2026-10-01'), 'Earlier today');
  assert.equal(recency('2026-10-01', '2026-10-02'), 'Yesterday');
  assert.equal(recency('2026-10-31', '2026-11-03'), '3 days ago');
});

test('date labels follow elapsed days across a year boundary, staggering only close dates', () => {
  const dates = ['2025-12-20','2025-12-21','2025-12-22','2026-01-09','2026-01-19'];
  const visits = dates.toReversed().map(date => ({date, sets:[{load:140, reps:5}]}));
  const {points} = weightChart(visits);
  const ticks = dateTicks(points, 240);
  assert.deepEqual(ticks.map(t => t.date), dates);
  assert.deepEqual(ticks.map(t => t.x), [0, 100/30, 200/30, 2000/30, 100]);
  assert.deepEqual(ticks.map(t => t.row), [0, 1, 2, 0, 0]);
  assert.deepEqual(dateTicks([points[0], ...points], 240), ticks);
  assert.equal(recency(dates[0], dates.at(-1)), '30 days ago');
});

test('weight axis covers small, flat and large ranges with at least five readable levels', () => {
  for (const [low, high] of [[0,0],[135,135],[42.5,45],[98.25,98.75],[105,225]]) {
    const {ticks,points} = weightChart([
      {date:'2026-11-12', sets:[{load:high,reps:6}]},
      {date:'2026-10-01', sets:[{load:low,reps:5}]}
    ]);
    assert.ok(ticks.length >= 5 && ticks.length <= 8);
    const step = ticks[0] - ticks[1];
    assert.ok(step > 0 && ticks.at(-1) >= 0);
    ticks.forEach((tick, i) => assert.ok(Math.abs(tick - (ticks[0] - step * i)) < 1e-9));
    for (const p of points) {
      assert.ok(p.y >= 0 && p.y <= 100);
      assert.ok(Math.abs(ticks[0] - p.y / 100 * (ticks[0] - ticks.at(-1)) - p.weight) < 1e-9);
    }
  }
});
