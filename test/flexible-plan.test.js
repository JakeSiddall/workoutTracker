import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {openDatabase,createSession,getToday,getSession,setStretch,logSet,logHold,addReps,
  completeSession,cancelSession,saveSessionForLater,resolveExercise} from '../server/db.js';
import {lastEntry} from '../src/workout-display.js';

const request = s => ({requestId:randomUUID(),revision:s?.revision});
const start = (db,templateId,express=false) => createSession(db,{
  ...request(),templateId,express,performedDate:getToday(db).date,timezone:'America/Los_Angeles'
});
const exercise = (s,id) => s.exercises.find(e=>e.exercise_id===id);
const finish = (db,s) => completeSession(db,s.id,request(s));
const lift = (db,s,id) => logSet(db,s.id,exercise(s,id).sets.find(x=>x.kind==='work').id,
  {...request(s),actualLoad:125,actualReps:6});

function fixture(t,file=':memory:') {
  let time=new Date('2026-12-21T23:00:00Z');
  const clock=()=>time;
  const db=openDatabase(file,{clock});
  t.after(()=>db.open && db.close());
  return {db,clock,tick:iso=>{time=new Date(iso);}};
}

test('full and express previews match saved order, targets and logging modes', t=>{
  const {db}=fixture(t);
  const expected={
    'flex-a':['bench','rdl','pullups','calf'],
    'flex-b':['trapbar','ohp','row','pushups'],
    'flex-c':['close-grip','chinups','calf','knee-raise'],
    'knee-pt':[]
  };
  for(const card of getToday(db).templates) {
    for(const short of [false,true]) {
      if(short && card.id==='knee-pt') {
        assert.equal(card.express,null);
        assert.throws(()=>start(db,card.id,true),/express/);
        continue;
      }
      let s=start(db,card.id,short);
      const lifts=expected[card.id];
      const ids=short?lifts.slice(0,card.id==='flex-c'?2:3):lifts;
      assert.deepEqual(s.exercises.map(e=>e.exercise_id),['wall','goblet',...ids]);
      assert.equal(s.template_name_snapshot,card.name+(short?' · Express':''));
      const preview=short?card.express:card.full;
      assert.deepEqual(preview.map(x=>x.name),s.exercises.map(e=>e.name_snapshot));
      for(const [i,e] of s.exercises.entries()) {
        const work=e.sets.filter(x=>x.kind==='work');
        assert.equal(preview[i].sets??0,work.length);
        if(work.length) assert.equal(work[0].target_rep_min,preview[i].min);
        if(i<2) assert.equal(work.length,3);
        else if(short && work.length) assert.equal(work.length,2);
      }
      assert.equal(s.exercises[0].sets[0].target_duration_seconds,60);
      assert.equal(s.exercises[1].prescription.repMax,12);
      if(card.id==='flex-a') {
        const bench=exercise(s,'bench');
        assert.equal(bench.suggestion_load,145);
        assert.deepEqual(bench.sets.filter(x=>x.kind==='warmup').map(x=>x.target_load),[45,70,100,125]);
      }
      if(card.id==='flex-b') assert.ok(exercise(s,'trapbar').prescription.warmupEnabled);
      if(card.id==='flex-c') {
        if(!short) assert.equal(exercise(s,'calf').prescription.repMin,12);
        const chin=exercise(s,'chinups');
        assert.equal(chin.tracking_mode_snapshot,'total_reps');
        s=addReps(db,s.id,chin.id,{...request(s),reps:4});
        assert.equal(lastEntry(s.exercises),'4 chin-ups');
      }
      cancelSession(db,s.id,request(s));
    }
  }
});

test('primary rotation survives missed weeks and ignores PT, empty, cancelled and optional sessions',t=>{
  const {db,tick}=fixture(t);
  const next=()=>getToday(db).recommendedTemplateId;
  assert.equal(next(),'flex-a');
  finish(db,start(db,'flex-a'));
  const warmup=start(db,'flex-a');
  finish(db,logSet(db,warmup.id,exercise(warmup,'bench').sets[0].id,
    {...request(warmup),actualLoad:45,actualReps:8}));
  assert.equal(getToday(db).strengthCount,0);
  const cancelled=lift(db,start(db,'flex-a'),'bench');
  cancelSession(db,cancelled.id,request(cancelled));
  assert.equal(next(),'flex-a');
  finish(db,lift(db,start(db,'strength-a'),'bench'));
  assert.equal(next(),'flex-b');
  tick('2026-12-22T23:00:00Z');
  finish(db,lift(db,start(db,'flex-b',true),'trapbar'));
  assert.equal(next(),'flex-c');
  assert.equal(getToday(db).strengthCount,2);
  finish(db,lift(db,start(db,'flex-c'),'close-grip'));
  assert.equal(next(),'flex-a');
  finish(db,lift(db,start(db,'flex-a',true),'bench'));
  tick('2027-01-18T23:00:00Z');
  assert.equal(getToday(db).strengthCount,0);
  assert.equal(next(),'flex-b');
  finish(db,lift(db,start(db,'strength-c'),'trapbar'));
  assert.equal(next(),'flex-a');
});

function pt(db,s,count=3) {
  for(const set of exercise(s,'wall').sets) s=logHold(db,s.id,set.id,{...request(s),actualDurationSeconds:55,advanceOnLastSet:true});
  for(const set of exercise(s,'goblet').sets.slice(0,count)) s=logSet(db,s.id,set.id,
    {...request(s),actualLoad:20,actualReps:9,advanceOnLastSet:true});
  return s;
}

test('PT counts submitted work once per day, with a local Monday reset and no strength credit',t=>{
  const {db,tick}=fixture(t);
  const days=()=>getToday(db).ptDays;
  finish(db,pt(db,start(db,'flex-b'),2));
  assert.deepEqual(days(),[]);
  const active=pt(db,start(db,'knee-pt'));
  assert.deepEqual(days(),[]);
  finish(db,active);
  finish(db,pt(db,start(db,'flex-a',true)));
  assert.deepEqual(days(),['2026-12-21']);
  tick('2026-12-23T12:00:00Z');
  const s=pt(db,start(db,'knee-pt'));
  cancelSession(db,s.id,request(s));
  assert.deepEqual(days(),['2026-12-21']);
  finish(db,pt(db,start(db,'flex-a')));
  tick('2026-12-28T07:59:00Z');
  finish(db,pt(db,start(db,'knee-pt')));
  assert.deepEqual(days(),['2026-12-21','2026-12-23','2026-12-27']);
  assert.equal(getToday(db).strengthCount,0);
  assert.equal(getToday(db).recommendedTemplateId,'flex-a');
  tick('2026-12-28T08:00:00Z');
  assert.deepEqual(days(),[]);
});

test('daily stretches support correction, retry after undo, timezone rollover and save outside sessions',t=>{
  const {db,tick}=fixture(t);
  const body={...request(),day:'2026-12-21',slot:2,done:true,timezone:'America/Los_Angeles'};
  for(const invalid of [{done:1},{slot:4},{slot:0},{slot:1.5},{timezone:'wrong'},{day:'2026-12-20'}])
    assert.throws(()=>setStretch(db,{...body,...invalid}));
  setStretch(db,body);
  assert.deepEqual(getToday(db).stretches,[2]);
  assert.throws(()=>setStretch(db,{...body,slot:1}),e=>e.status===409);
  setStretch(db,{...body,...request(),done:false});
  setStretch(db,body);
  assert.deepEqual(getToday(db).stretches,[]);
  for(const slot of [1,2,3]) setStretch(db,{...body,...request(),slot});
  tick('2026-12-22T07:59:59Z');
  assert.deepEqual(getToday(db,'UTC').stretches,[]);
  assert.deepEqual(getToday(db).stretches,[1,2,3]);
  tick('2026-12-22T08:00:00Z');
  assert.deepEqual(getToday(db).stretches,[]);
  assert.equal(db.prepare('SELECT count(*) n FROM quad_stretches').get().n,3);
  assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,0);
});

test('upgrade preserves all history, saved focus, equipment and rep targets across two restarts',t=>{
  const dir=mkdtempSync(path.join(tmpdir(),'plan-upgrade-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'tracker.sqlite');
  const {db,clock,tick}=fixture(t,file);
  // Reconstruct the previous catalog and an existing A/C database.
  db.exec(`DELETE FROM template_exercises WHERE template_id NOT IN ('strength-a','strength-c');
    DELETE FROM workout_templates WHERE plan_label='Flexible strength';
    DELETE FROM exercises WHERE id IN ('close-grip','chinups','knee-raise');
    UPDATE app_settings SET active_plan_label='A / C rotation';
    UPDATE template_exercises SET total_rep_target=17 WHERE id='a-pullups';
    UPDATE exercises SET equipment_min=82 WHERE id='trapbar';
    DROP TABLE quad_stretches;`);
  const legacy=id=>createSession(db,{...request(),templateId:id,performedDate:'2026-12-21',timezone:'America/Los_Angeles'});
  let a=lift(db,legacy('strength-a'),'bench');
  a=addReps(db,a.id,exercise(a,'pullups').id,{...request(a),reps:7});
  finish(db,a);
  const c=lift(db,legacy('strength-c'),'trapbar');
  finish(db,c);
  const abandoned=lift(db,legacy('strength-a'),'bench');
  cancelSession(db,abandoned.id,request(abandoned));
  const ongoing=legacy('strength-c');
  const saved=saveSessionForLater(db,ongoing.id,request(ongoing));
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t=>t.name);
  const records=connection=>Object.fromEntries(tables.map(table=>[table,connection.prepare('SELECT * FROM '+table+' ORDER BY rowid').all()]));
  const before=records(db);
  db.close();
  for(let i=0;i<2;i++) {
    const upgraded=openDatabase(file,{clock});
    try {
      const after=records(upgraded);
      for(const table of tables) {
        const additive=['template_exercises','workout_templates','exercises'].includes(table);
        assert.deepEqual(additive?after[table].slice(0,before[table].length):after[table],before[table],table);
      }
      assert.deepEqual(getSession(upgraded,saved.id),saved);
      assert.equal(upgraded.pragma('integrity_check',{simple:true}),'ok');
      assert.deepEqual(upgraded.pragma('foreign_key_check'),[]);
    } finally {upgraded.close();}
  }
  const current=openDatabase(file,{clock});
  t.after(()=>current.close());
  assert.equal(getToday(current).activeSessionId,saved.id);
  cancelSession(current,saved.id,request(saved));
  tick('2026-12-29T23:00:00Z');
  let next=start(current,'flex-a');
  assert.equal(exercise(next,'pullups').target_total_reps,17);
  for(const e of next.exercises.slice(0,2)) next=resolveExercise(current,next.id,e.id,request(next),'skipped');
  assert.deepEqual(next.recentWork[0].sets,[{load:125,reps:6}]);
  finish(current,next);
  assert.equal(exercise(start(current,'flex-b'),'trapbar').prescription.equipmentMin,82);
});
