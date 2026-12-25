import React, {useState} from 'react';
import {ShoulderPreview} from './Shoulder.jsx';
import {Check} from './SetExercise.jsx';

function prescription(row) {
  if (row.hold) return `${row.sets} × ${row.hold}s+`;
  if (!row.sets) return row.total == null ? 'Total reps' : `${row.total} total`;
  const reps=row.min===row.max?row.min:`${row.min}–${row.max}`;
  const unit=row.hipCore?.unit;
  return (row.sets===1?'':row.sets+' × ')+reps+(unit?' '+unit.replace('reps/','/'):'');
}

function Progress({today}) {
  const days = Array.from({length:7},(_,i)=>{
    const date = new Date(today.weekStart+'T00:00:00Z');
    date.setUTCDate(date.getUTCDate()+i);
    return date.toISOString().slice(0,10);
  });
  return <section className="weekly" aria-label="This week">
    <div className="between">
      <strong>Knee PT · {today.ptDays.length}/3 days</strong>
      <span>{today.strengthCount} strength {today.strengthCount===1?'session':'sessions'}</span>
    </div>
    <div className="pt-week">{days.map((day,i)=>{
      const logged=today.ptDays.includes(day);
      return <div key={day} className={logged?'logged':''} aria-current={day===today.date?'date':undefined}
        aria-label={day+(logged?' PT logged':'')}>
        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i]}
        <span>{logged?<Check/>:Number(day.slice(-2))}</span>
      </div>;
    })}</div>
    <div className="between core-goal">
      <strong>Hip &amp; Core · {today.hipCoreCount}/2 sessions</strong>
      <strong>Shoulders · {today.shoulderCount}/2</strong>
    </div>
  </section>;
}

function Stretches({today,onStretch,disabled}) {
  return <section className="stretch">
    <div className="between">
      <h2>Chair quad stretch</h2><strong aria-live="polite">{today.stretches.length}/3 today</strong>
    </div>
    <p>Two 30-second holds each time</p>
    <div className="stretch-slots">{[1,2,3].map(slot=>{
      const done=today.stretches.includes(slot);
      return <button type="button" key={slot} aria-pressed={done} disabled={disabled}
        onClick={()=>onStretch(slot,!done)}>{done && <Check/>}Stretch {slot}</button>;
    })}</div>
  </section>;
}

export default function Today({today,onStart,onResume,onStretch}) {
  const [selected,setSelected]=useState(today.recommendedTemplateId);
  const [short,setShort]=useState(false);
  const [shoulders,setShoulders]=useState(false);
  const [rounds,setRounds]=useState(1);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const template=today.templates.find(t=>t.id===selected);
  const recommended=today.templates.find(t=>t.id===today.recommendedTemplateId);
  const express=short && Boolean(template?.express);
  const standalone=selected==='hip-core';
  const lineup=express?(shoulders?template.expressWithShoulders:template.express):template?.full.filter(row=>!standalone || row.hipCore.block!=='Round 2');
  const date=new Date(today.date+'T00:00:00Z').toLocaleDateString('en-US',{
    weekday:'long',month:'short',day:'numeric',timeZone:'UTC'
  });
  async function submit(action) {
    if (busy) return;
    setBusy(true);
    setError('');
    try { await action(); }
    catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <main className="today">
    <header className="between"><h1>Today</h1><time dateTime={today.date}>{date}</time></header>
    <Progress today={today}/>
    {error && <p className="error" role="alert">{error}</p>}
    {today.activeSessionId ?
      <button className="primary full" disabled={busy} onClick={()=>submit(()=>onResume(today.activeSessionId))}>
        Resume {today.activeName || 'workout'}
      </button> : template && <>
      <div className="between plan-title">
        <h2>Choose a workout</h2>
        <span>{recommended.id==='flex-c'?'Optional':'Up next'} · {recommended.name}</span>
      </div>
      <div className="plan-tabs" role="group" aria-label="Workout">
        {today.templates.map(t=><button key={t.id} type="button" aria-pressed={t.id===selected} disabled={busy}
          onClick={()=>setSelected(t.id)}>{t.name}</button>)}
      </div>
      <section className="lineup">
        {template.express && <div className="formats" role="group" aria-label="Workout length">
          <button aria-pressed={!express} disabled={busy} onClick={()=>setShort(false)}>Full</button>
          <button aria-pressed={express} disabled={busy} onClick={()=>setShort(true)}>Express</button>
        </div>}
        {express && <label className="check">
          <input type="checkbox" checked={shoulders} disabled={busy} onChange={e=>setShoulders(e.target.checked)}/>
          Add Shoulder Activation · ~5 min
        </label>}
        {selected==='primer' && <p>About 10 minutes · Warm up your shoulders, then finish with hip steps and core work. Your next lift stays the same.</p>}
        {standalone && <>
          <div className="formats" role="group" aria-label="Strength rounds">
            {[1,2].map(n=><button key={n} aria-pressed={rounds===n} disabled={busy} onClick={()=>setRounds(n)}>
              {n===1?'1 round · ~6 min':'2 rounds · ~10 min'}
            </button>)}
          </div>
          <p>Start with one round. Use bodyweight until the blue band feels manageable. At the gym, a cable works for presses.</p>
        </>}
        {lineup.map((row,i)=>{
          if(row.shoulder) return <ShoulderPreview row={row} key={i}/>;
          const block=row.hipCore?.block;
          return <React.Fragment key={i}>
            {block && block!==lineup[i-1]?.hipCore?.block && <h3 className="eyebrow">
              {block==='Round 1'?`Strength · ${rounds===1?'1 round':'2 rounds'}`:block==='Finisher'?'Hip & Core finisher':block==='Activation'?'Hip activation':block}
            </h3>}
            <div className="between movement">
              <span>{row.name}{row.optional && <small> · Optional</small>}</span>
              <strong>{prescription(row)}</strong>
            </div>
          </React.Fragment>;
        })}
        {standalone && <p>One complete strength round counts toward your weekly goal. Your next lift stays the same.</p>}
        {selected==='knee-pt' && <p>PT only. Your next strength workout stays the same.</p>}
        <button className="primary full" disabled={busy} onClick={()=>submit(()=>onStart(template.id,express,standalone?rounds:undefined,express?shoulders:undefined))}>
          Start {template.name}{express?' · Express':''}
        </button>
      </section>
    </>}
    <Stretches today={today} onStretch={(slot,done)=>submit(()=>onStretch(slot,done))} disabled={busy}/>
    <details><summary>How progress works</summary>
      <p>Check all seven shoulder movements and submit the workout to earn one of two weekly shoulder sessions. This does not advance the strength rotation.</p>
      <p>For Hip &amp; Core, log at least one positive set of both finisher exercises, all three Primer core exercises or all four exercises in one standalone strength round. Each submitted workout counts once. Activation alone earns no credit.</p>
      <p>Finish three wall holds and three goblet sets in submitted workouts to count a PT day. Shorter holds and sets count too. Each day counts once, Monday through Sunday.</p>
      <p>Alternate A and B. After both this week, C is optional. Express keeps PT and trims the lifts. Only logged strength work advances the rotation.</p>
      <p>Tap a stretch again to undo it. Stretches have their own daily goal.</p>
    </details>
  </main>;
}
