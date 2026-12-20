import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openDatabase,createSession,getSession,logSet,logHold,skipSet,completeSession,setTarget} from '../server/db.js';
import {lastEntry,loadCue,restDisplay,previewWorkWeight} from '../src/workout-display.js';

function start(t, templateId='strength-a') {
  const db=openDatabase(':memory:', {clock: () => new Date('2026-09-12T12:00:00Z')});
  t.after(()=>db.close());
  const session=createSession(db,{requestId:randomUUID(),templateId,performedDate:'2026-09-12',timezone:'UTC'});
  return {db,session};
}

function request(session, values={}) {
  return {requestId:randomUUID(),revision:session.revision,advanceOnLastSet:true,...values};
}

test('rest uses the saved deadline before, at and after zero, including long absences',()=>{
  const deadline='2026-09-12T12:00:00Z';
  const at=ms=>restDisplay(deadline,Date.parse(deadline)+ms);
  assert.deepEqual(at(-61600),{label:'Rest remaining',time:'1:02'});
  assert.deepEqual(at(0),{label:'Rest target reached',time:'0:00'});
  assert.deepEqual(at(12000),{label:'Past rest target',time:'−0:12'});
  assert.equal(at(7201000).time,'−120:01');
});

test('plate changes use the edited load and last actual on the same lift',t=>{
  const {db,session}=start(t);
  const bench=session.exercises[0];
  assert.deepEqual(loadCue(bench,45),['Start with the bar','45 lb barbell']);
  const saved=logSet(db,session.id,bench.sets[0].id,request(session,{actualLoad:50,actualReps:7,rir:0}));
  const current=saved.exercises[0];
  assert.equal(lastEntry(saved.exercises),'50 lb × 7');
  assert.equal(current.sets[0].rir,0);
  assert.equal(current.sets[1].target_load,70);
  assert.deepEqual(loadCue(current,70),['+10 lb per side','+20 lb total']);
  assert.deepEqual(loadCue(current,'47.5'),['−1.25 lb per side','−2.5 lb total']);
  assert.deepEqual(loadCue(current,'50'),['Same weight']);
  assert.deepEqual(loadCue(current,''),['Enter weight']);
  assert.deepEqual(loadCue(saved.exercises[1],70),['Total weight']);
  assert.deepEqual(loadCue({...current,prescription:{barWeight:null}},60),['+10 lb total']);
  assert.deepEqual(loadCue({...current,load_basis_snapshot:'per_hand'},60),['+10 lb per hand']);
});

test('work weight previews the current warm-up and matches Apply without restarting rest',t=>{
  const {db,session}=start(t);
  const first=session.exercises[0].sets[0];
  const saved=logSet(db,session.id,first.id,request(session,{actualLoad:45,actualReps:9}));
  const bench=saved.exercises[0];
  for (const value of ['', '-1', '145']) assert.equal(previewWorkWeight(bench,value),null);
  const preview=previewWorkWeight(bench,'135');
  assert.deepEqual(preview[0],bench.sets[0]);
  assert.deepEqual(preview.map(s=>s.target_load),[45,65,95,115,135,135,135]);
  assert.deepEqual(loadCue(bench,preview[1].target_load),['+10 lb per side','+20 lb total']);
  assert.equal(bench.sets[1].target_load,70);
  const applied=setTarget(db,saved.id,bench.id,request(saved,{chosenTargetLoad:135}));
  const targets=sets=>sets.map(s=>[s.kind,s.status,s.target_load,s.target_rep_min,s.target_rep_max]);
  assert.deepEqual(targets(applied.exercises[0].sets),targets(preview));
  assert.equal(applied.rest_ends_at,saved.rest_ends_at);
});

test('preview respects skipped warm-ups, changes reps and moves to work when no ramp remains',t=>{
  const {db,session}=start(t);
  const saved=skipSet(db,session.id,session.exercises[0].sets[0].id,request(session));
  const bench=saved.exercises[0];
  const lighter=previewWorkWeight(bench,'90');
  assert.deepEqual(lighter[0],bench.sets[0]);
  assert.deepEqual([lighter[1].target_load,lighter[1].target_rep_min],[65,3]);
  const work=previewWorkWeight(bench,'45');
  assert.equal(work[1].kind,'work');
  assert.equal(work[1].target_load,45);
  const started=logSet(db,saved.id,work[1].id,request(saved,{actualLoad:45,actualReps:5}));
  assert.equal(previewWorkWeight(started.exercises[0],'155'),null);
});

test('final log and advance share one revision, deadline and retry result',t=>{
  let {db,session}=start(t);
  const [bench,rdl]=session.exercises;
  const actual={actualLoad:145,actualReps:5};
  assert.throws(()=>logSet(db,session.id,rdl.sets[0].id,request(session,actual)),/not active/);
  for(const set of bench.sets.slice(0,-1)) {
    session=logSet(db,session.id,set.id,request(session,{actualLoad:set.target_load,actualReps:set.target_rep_min}));
    assert.equal(session.active_exercise_order,bench.sort_order);
  }
  const id=bench.sets.at(-1).id;
  assert.throws(()=>logSet(db,session.id,id,request(session,{...actual,actualReps:-1})),/invalid/);
  assert.deepEqual(getSession(db,session.id),session);
  const body=request(session,actual);
  const before=Date.now();
  const saved=logSet(db,session.id,id,body);
  const offset=bench.prescription.restSeconds*1000;
  assert.ok(Date.parse(saved.rest_ends_at)>=before+offset && Date.parse(saved.rest_ends_at)<=Date.now()+offset);
  assert.equal(saved.revision,session.revision+1);
  assert.equal(saved.active_exercise_order,rdl.sort_order);
  assert.equal(saved.exercises[0].status,'completed');
  assert.equal(saved.exercises[1].status,'pending');
  assert.deepEqual(logSet(db,session.id,id,body),saved);
  assert.throws(()=>logSet(db,session.id,id,request(session,actual)),/changed elsewhere/);
  assert.deepEqual(getSession(db,session.id),saved);
});

test('holds and skips advance without inventing work, and finishing stays explicit',t=>{
  let {db,session}=start(t,'strength-c');
  const [holds,goblet]=session.exercises;
  for(const hold of holds.sets) {
    session=logHold(db,session.id,hold.id,request(session,{actualDurationSeconds:55}));
  }
  assert.equal(session.active_exercise_order,goblet.sort_order);
  assert.equal(session.rest_ends_at,null);
  assert.equal(lastEntry(session.exercises),'55 sec');
  for(const exercise of session.exercises.slice(1,-1)) {
    for(const set of exercise.sets) {
      session=skipSet(db,session.id,set.id,request(session));
    }
    assert.equal(session.exercises.find(e=>e.id===exercise.id).status,'skipped');
    assert.equal(session.rest_ends_at,null);
  }
  for(const set of session.exercises.at(-1).sets) {
    session=logSet(db,session.id,set.id,request(session,{actualLoad:0,actualReps:8}));
  }
  assert.equal(lastEntry(session.exercises),'8 reps');
  assert.ok(session.exercises.every(e=>e.status!=='pending'));
  assert.equal(session.status,'in_progress');
  assert.equal(completeSession(db,session.id,request(session)).status,'completed');
});
