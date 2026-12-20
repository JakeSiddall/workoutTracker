import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import {openDatabase, createSession, getSession, resolveExercise, setTarget, logWarmup, logSet} from '../server/db.js';
import {previewWorkWeight} from '../src/workout-display.js';

const request = (session, values) => ({requestId:randomUUID(), revision:session.revision, ...values});
const rdl = session => session.exercises.find(e => e.exercise_id === 'rdl');
const pending = exercise => exercise.sets.find(s => s.status === 'pending');

function start(t) {
  const db = openDatabase(':memory:', {clock: () => new Date('2026-12-19T12:00:00Z')});
  t.after(() => db.close());
  const session = createSession(db, {requestId:randomUUID(), templateId:'strength-a', performedDate:'2026-12-19', timezone:'UTC'});
  const bench = session.exercises[0];
  return {db, bench, session:resolveExercise(db,session.id,bench.id,request(session),'skipped')};
}

test('RDL starts with work-weight setup and keeps warm-up settings at the top level', async t => {
  const vite = await createServer({
    configFile:false, server:{middlewareMode:true, ws:false, watch:null}, optimizeDeps:{noDiscovery:true}
  });
  t.after(() => vite.close());
  const {default:SetExercise} = await vite.ssrLoadModule('/src/SetExercise.jsx');
  const {db, bench, session} = start(t);
  function render(exercise) {
    return renderToStaticMarkup(React.createElement(SetExercise,{session,exercise,next:pending(exercise)}));
  }
  const setup = render(rdl(session));
  assert.match(setup,/Work weight in lb/);
  assert.match(setup,/Start warm-ups/);
  assert.match(setup,/Log a warm-up manually/);
  assert.doesNotMatch(setup,/Actual reps|Log set/);
  const ready = setTarget(db,session.id,rdl(session).id,request(session,{chosenTargetLoad:95}));
  const warmup = render(rdl(ready));
  assert.match(warmup,/Warm-up 1 of 3/);
  assert.match(warmup,/Log warm-up/);
  const disabled = render({...rdl(session),prescription:{...rdl(session).prescription,warmupEnabled:false}});
  for (const markup of [setup, warmup, disabled, render(bench)]) {
    const parts = markup.split('<summary>Warm-up settings</summary>');
    assert.equal(parts.length,2);
    const before = parts[0];
    assert.equal(before.match(/<details/g).length, (before.match(/<\/details>/g) ?? []).length + 1);
  }
  assert.match(warmup,/<summary>Work weight<\/summary>/);
  assert.doesNotMatch(render(session.exercises.find(e => e.exercise_id === 'goblet')), /Warm-up settings|Log a warm-up/);
});

test('an untargeted RDL can log a manual warm-up, then generate and log the remaining ramp', t => {
  let {db,session} = start(t);
  const exercise = rdl(session);
  const workIds = exercise.sets.map(s => s.id);
  const body = request(session,{actualLoad:45,actualReps:9});
  assert.throws(()=>logWarmup(db,session.id,session.exercises[0].id,body),/not active/);
  assert.throws(()=>logWarmup(db,session.id,exercise.id,{...body,actualReps:1.5}),/invalid/);
  session = logWarmup(db,session.id,exercise.id,body);
  assert.deepEqual(logWarmup(db,session.id,exercise.id,body),session);
  const manual = rdl(session).sets[0];
  assert.deepEqual([manual.kind,manual.status,manual.actual_load,manual.actual_reps],['warmup','completed',45,9]);
  assert.ok(session.rest_ends_at);
  assert.equal(rdl(session).chosen_target_load,null);
  const planned = previewWorkWeight(rdl(session),'95');
  assert.deepEqual(planned.map(s=>s.target_load),[null,65,80,95,95,95]);
  session = setTarget(db,session.id,exercise.id,request(session,{chosenTargetLoad:95}));
  assert.deepEqual(rdl(session).sets[0],manual);
  assert.throws(()=>logWarmup(db,session.id,exercise.id,request(session,{actualLoad:45,actualReps:8})),/pending warm-ups/);
  for (const load of [65,80]) {
    const next = pending(rdl(session));
    assert.equal(next.kind,'warmup');
    assert.equal(next.target_load,load);
    session = logSet(db,session.id,next.id,request(session,{actualLoad:load,actualReps:next.target_rep_min,advanceOnLastSet:true}));
  }
  const restored = rdl(getSession(db,session.id));
  assert.equal(session.active_exercise_order,exercise.sort_order);
  assert.deepEqual(restored.sets.filter(s=>s.status==='pending').map(s=>s.id),workIds);
  assert.equal(pending(restored).prescribed_set_ordinal,1);
});

test('going straight to RDL work skips only the pending ramp and keeps the work target', t => {
  let {db,session} = start(t);
  const id = rdl(session).id;
  session = setTarget(db,session.id,id,request(session,{chosenTargetLoad:95,skipWarmups:true}));
  assert.deepEqual(rdl(session).sets.map(s=>s.status),['skipped','skipped','skipped','pending','pending','pending']);
  const work = pending(rdl(session));
  assert.equal(work.target_load,95);
  session = logSet(db,session.id,work.id,request(session,{actualLoad:95,actualReps:7,advanceOnLastSet:true}));
  assert.throws(()=>logWarmup(db,session.id,id,request(session,{actualLoad:45,actualReps:8})),/unstarted work/);
  assert.deepEqual(getSession(db,session.id),session);
});

test('an empty-bar target still allows manual warm-ups without consuming work sets', t => {
  let {db,session} = start(t);
  const id = rdl(session).id;
  session = setTarget(db,session.id,id,request(session,{chosenTargetLoad:45}));
  const first = pending(rdl(session));
  assert.equal(first.kind,'work');
  for (const actualReps of [8,5]) {
    session = logWarmup(db,session.id,id,request(session,{actualLoad:45,actualReps}));
  }
  const exercise = rdl(session);
  assert.deepEqual(exercise.sets.filter(s=>s.kind==='warmup').map(s=>s.actual_reps),[8,5]);
  assert.deepEqual(exercise.sets.map(s=>s.sort_order),[1,2,3,4,5]);
  assert.equal(pending(exercise).id,first.id);
  assert.equal(pending(exercise).target_load,45);
});
