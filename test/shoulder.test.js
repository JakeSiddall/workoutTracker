import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {openDatabase,getToday,createSession,getSession,checkShoulder,resolveExercise,saveSessionForLater,
  resumeSession,completeSession,cancelSession,logSet} from '../server/db.js';

const request=s=>({requestId:randomUUID(),revision:s?.revision});
const start=(db,templateId='primer',options={})=>createSession(db,{...request(),templateId,
  performedDate:getToday(db).date,timezone:'America/Los_Angeles',...options});
const block=s=>s.exercises.find(e=>e.exercise_id==='shoulder-activation');
const check=(db,s,position,done=true)=>checkShoulder(db,s.id,block(s).id,{...request(s),position,done});
const all=(db,s)=>[1,2,3,4,5,6,7].reduce((state,i)=>check(db,state,i),s);
const finish=(db,s)=>completeSession(db,s.id,request(s));
const skip=(db,s)=>resolveExercise(db,s.id,s.exercises[s.active_exercise_order-1].id,request(s),'skipped');

function fixture(t,file=':memory:'){
  let now=new Date('2026-12-22T00:00:00Z');
  const clock=()=>now;
  const db=openDatabase(file,{clock});
  t.after(()=>db.open && db.close());
  return {db,clock,tick:iso=>{now=new Date(iso);}};
}

test('shoulder checklist follows PT in full and opted-in Express only and leaves ramps and rotation intact',t=>{
  const {db}=fixture(t);
  for(const id of ['flex-a','flex-b','flex-c']){
    const template=getToday(db).templates.find(t=>t.id===id);
    for(const options of [{},{express:true},{express:true,includeShoulders:true}]){
      let s=start(db,id,options);
      const preview=options.includeShoulders?template.expressWithShoulders:options.express?template.express:template.full;
      assert.deepEqual(s.exercises.map(e=>e.name_snapshot),preview.map(e=>e.name));
      if(!options.express || options.includeShoulders) {
        const e=block(s);
        assert.equal(e.sort_order,3);
        assert.deepEqual(e.prescription.shoulder,preview[2].shoulder);
        assert.throws(()=>check(db,s,1),/not active/);
        s=skip(db,skip(db,s));
        s=check(db,s,1);
        assert.equal(s.rest_ends_at,null);
        const firstLift=s.exercises[3];
        s=skip(db,s);
        assert.equal(s.active_exercise_order,4);
        assert.deepEqual(s.exercises[3].sets,firstLift.sets);
        assert.throws(()=>check(db,s,2),/not active/);
      } else assert.equal(block(s),undefined);
      finish(db,s);
    }
  }
  assert.equal(getToday(db).shoulderCount,0);
  assert.equal(getToday(db).strengthCount,0);
  assert.equal(getToday(db).recommendedTemplateId,'flex-a');
  assert.throws(()=>start(db,'flex-a',{includeShoulders:true}),/Express/);
  assert.throws(()=>start(db,'flex-b',{express:true,includeShoulders:1}),/Express/);
  assert.throws(()=>start(db,'primer',{express:true}),/express/);
  assert.throws(()=>start(db,'primer',{rounds:1}),/rounds/);
});

test('Primer has ordered cord cues, independent shoulder and hip credit, no invented loads or PT',t=>{
  const {db,tick}=fixture(t);
  let s=start(db);
  assert.deepEqual(s.exercises.map(e=>e.exercise_id),
    ['shoulder-activation','lateral-step','cowboy-walk','drop-step','hip-march','plank-clam','pallof']);
  const e=block(s);
  assert.deepEqual(e.sets,[]);
  assert.deepEqual([e.prescription.repMin,e.prescription.repMax],[5,8]);
  assert.deepEqual(e.prescription.shoulder.map(m=>[m.height,m.cord]),[
    ['Eye','Yellow'],['Eye','Purple'],['Eye','Yellow'],['Knee','Purple'],
    ['Knee','Purple'],['Knee','Yellow'],['Knee','Purple']]);
  s=all(db,s);
  assert.equal(getToday(db).shoulderCount,0);
  s=resolveExercise(db,s.id,e.id,request(s),'completed');
  assert.equal(s.active_exercise_order,2);
  for(const x of s.exercises.slice(1)) {
    s=logSet(db,s.id,x.sets[0].id,{...request(s),actualReps:x.prescription.repMin,actualLoad:0,
      equipment:x.prescription.hipCore.equipment[0],advanceOnLastSet:true});
  }
  finish(db,s);
  const today=getToday(db);
  assert.equal(today.shoulderCount,1);
  assert.equal(today.hipCoreCount,1);
  assert.equal(today.strengthCount,0);
  assert.equal(today.recommendedTemplateId,'flex-a');
  assert.deepEqual(today.ptDays,[]);
  const cancelled=all(db,start(db));
  cancelSession(db,cancelled.id,request(cancelled));
  assert.equal(getToday(db).shoulderCount,1);
  s=skip(db,skip(db,start(db,'flex-a')));
  s=all(db,s);
  tick('2026-12-22T08:01:00Z');
  assert.equal(getToday(db).shoulderCount,2);
  assert.equal(getToday(db).hipCoreCount,1);
  assert.equal(getToday(db).strengthCount,0);
  tick('2026-12-28T08:00:00Z');
  assert.equal(getToday(db).shoulderCount,0);
});

test('check, undo, retry, stale revision, restart and partial submission keep exact progress',t=>{
  const dir=mkdtempSync(path.join(tmpdir(),'primer-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'fixture.sqlite');
  const {db,clock}=fixture(t,file);
  let s=start(db);
  for(const index of [0,1.5,8]) assert.throws(()=>check(db,s,index));
  assert.throws(()=>check(db,s,1,1));
  const body={...request(s),position:3,done:true};
  const apply=req=>checkShoulder(db,s.id,block(s).id,req);
  s=apply(body);
  assert.deepEqual(apply(body),s);
  assert.throws(()=>apply({...body,position:2}),e=>e.status===409);
  assert.throws(()=>apply({...body,requestId:randomUUID()}),e=>e.status===409);
  s=check(db,all(db,s),3,false);
  s=saveSessionForLater(db,s.id,request(s));
  db.close();
  const next=openDatabase(file,{clock});
  t.after(()=>next.close());
  assert.deepEqual(getSession(next,s.id),s);
  s=resumeSession(next,s.id,request(s));
  assert.deepEqual(block(s).checked,[1,2,4,5,6,7]);
  s=finish(next,s);
  assert.equal(block(s).status,'skipped');
  assert.equal(block(s).checked.length,6);
  assert.equal(getToday(next).shoulderCount,0);
  assert.equal(getToday(next).hipCoreCount,0);
  assert.deepEqual(next.pragma('foreign_key_check'),[]);
});
