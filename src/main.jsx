import React,{useEffect,useMemo,useRef,useState} from 'react';
import ExitWorkout from './exit-workout.js';
import {createRoot} from 'react-dom/client';
import {WeightChart} from './RecentWork.jsx';
import SetExercise, {Check} from './SetExercise.jsx';
import {lastEntry,restDisplay} from './workout-display.js';
import './styles.css';

const requestId=()=>crypto.randomUUID();
async function api(url,options={}){const r=await fetch(url,{headers:{'content-type':'application/json'},...options});const data=await r.json();if(!r.ok)throw Object.assign(new Error(data.error||'Request failed'),{data});return data}
function Today({today,onStart,onResume}){const [selected,setSelected]=useState(today.recommendedTemplateId);const t=today.templates.find(x=>x.id===selected);return <main><p className="eyebrow">A / C rotation</p><h1>Today</h1><p className="muted">Next in your rotation: {today.templates.find(x=>x.id===today.recommendedTemplateId)?.name}</p>{today.activeSessionId?<button className="primary full" onClick={()=>onResume(today.activeSessionId)}>Resume workout</button>:<><label>Workout<select value={selected} onChange={e=>setSelected(e.target.value)}>{today.templates.map(x=><option key={x.id} value={x.id}>{x.name}{x.id===today.recommendedTemplateId?' · recommended':''}</option>)}</select></label><section className="card"><h2>{t.name}</h2>{t.exercises.map((x,i)=><div className="rule" key={x}>{i+1}. {x}</div>)}</section><button className="primary full" onClick={()=>onStart(selected)}>Start workout</button></>}</main>}

function Timer({deadline}) {
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const tick=()=>setNow(Date.now());
    const interval=setInterval(tick,250);
    document.addEventListener('visibilitychange',tick);
    window.addEventListener('focus',tick);
    return ()=>{
      clearInterval(interval);
      document.removeEventListener('visibilitychange',tick);
      window.removeEventListener('focus',tick);
    };
  },[]);
  const {time,label}=restDisplay(deadline,now);
  return <section className="rest">
    <div className="eyebrow">{label}</div>
    <strong role="timer" className={time.startsWith('−')?'overtime':''}
      style={{'--clock-size':`${155/(time.length+1)}cqw`}}>{time}</strong>
  </section>;
}

function WorkoutHeader({session,current}) {
  const previous=lastEntry(session.exercises);
  return <header className="workhead">
    <span>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m6 4 0 16M3 7v10m15-13v16m3-13v10M6 12h12M1 12h2m18 0h2"/>
      </svg>
      {session.template_name_snapshot || 'Workout'}
    </span>
    <span role="status">{previous ? <><Check/>{previous} logged</> :
      current && `Exercise ${current.sort_order} of ${session.exercises.length}`}</span>
  </header>;
}

function Pullups({session,exercise,save,onResolve}) {
  const [batch,setBatch]=useState('');
  const [total,setTotal]=useState(exercise.actual_total_reps??0);
  const [load,setLoad]=useState(exercise.actual_added_load??0);
  useEffect(()=>setTotal(exercise.actual_total_reps??0),[exercise.actual_total_reps]);
  const url=`/api/sessions/${session.id}/exercises/${exercise.id}`;
  async function addReps(){
    const result=await save(url+'/reps','POST',{reps:Number(batch)});
    if(result)setBatch('');
  }
  return <>
    <p className="muted">Bodyweight · target {exercise.target_total_reps??'not set'}</p>
    <div className="count">{exercise.actual_total_reps??0}<small> total reps</small></div>
    <label>Reps just completed
      <input type="number" inputMode="numeric" min="1" step="1" value={batch} placeholder="e.g. 6" onChange={e=>setBatch(e.target.value)}/>
    </label>
    <button className="primary full log-set" disabled={!Number.isInteger(Number(batch))||Number(batch)<1} onClick={addReps}>
      <Check/> Add reps
    </button>
    {exercise.pullupEntries.length>0 &&
      <button className="plain" onClick={()=>save(url+'/reps/undo','POST',{})}>
        Undo last entry ({exercise.pullupEntries.at(-1).reps})
      </button>}
    <details>
      <summary>Correct total or added weight</summary>
      <label>Actual total reps<input type="number" min="0" step="1" value={total} onChange={e=>setTotal(e.target.value)}/></label>
      <label>Added weight · lb<input type="number" min="0" value={load} onChange={e=>setLoad(e.target.value)}/></label>
      <button disabled={total===''||load===''} onClick={()=>save(url+'/total','PATCH',{
        actualTotalReps:Number(total),actualAddedLoad:Number(load)
      })}>Save correction</button>
    </details>
    <button className="full" onClick={()=>onResolve('completed')}>Finish pull-ups · I’m done</button>
  </>;
}

function Holds({session,exercise,next,save,onResolve}) {
  const [seconds,setSeconds]=useState('');
  if(!next)return <button className="primary full" onClick={()=>onResolve('completed')}>Continue</button>;
  const url=`/api/sessions/${session.id}/sets/${next.id}`;
  return <>
    <p className="muted">Hold {next.prescribed_set_ordinal} of {exercise.sets.length} · at least {next.target_duration_seconds} seconds</p>
    <label>Actual seconds held
      <input type="number" inputMode="numeric" min="0" step="1" value={seconds}
        placeholder="Not recorded" onChange={e=>setSeconds(e.target.value)}/>
    </label>
    <button className="primary full log-set" disabled={seconds===''||!Number.isInteger(Number(seconds))||Number(seconds)<0}
      onClick={()=>save(url+'/hold','POST',{actualDurationSeconds:Number(seconds),advanceOnLastSet:true})}>
      <Check/> Log hold
    </button>
    <details>
      <summary>Hold options &amp; history</summary>
      <button className="plain full" onClick={()=>save(url+'/skip','POST',{advanceOnLastSet:true})}>Skip hold</button>
      {exercise.sets.map(s=><div className="setrow" key={s.id}>
        <span>Hold {s.prescribed_set_ordinal}</span>
        <span>{s.status==='completed'?`${s.actual_duration_seconds} sec recorded`:s.status==='skipped'?'Skipped':'Not recorded'}</span>
      </div>)}
    </details>
  </>;
}

function Duration({onResolve}){const [minutes,setMinutes]=useState('');return <section className="current"><h2>8–10 minutes</h2><p className="muted">Follow your existing PT routine.</p><label>Actual minutes · optional<input type="number" min="0" value={minutes} placeholder="Not recorded" onChange={e=>setMinutes(e.target.value)}/></label><button className="primary full" onClick={()=>onResolve('completed',minutes===''?{}:{actualDurationSeconds:Math.round(Number(minutes)*60)})}>Mark done &amp; continue</button></section>}
function Workout({initial,onDone}){
  const [session,setSession]=useState(initial);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const inFlight=useRef(false);
  const [settling,setSettling]=useState(false);
  useEffect(()=>{window.scrollTo(0,0);},[]);
  useEffect(()=>{
    if(!settling)return;
    // A second tap in the same spot must not log the freshly mounted set.
    const timer=setTimeout(()=>setSettling(false),650);
    return ()=>clearTimeout(timer);
  },[settling]);
  const current=useMemo(()=>session.exercises.find(e=>e.sort_order===session.active_exercise_order)??session.exercises.find(e=>e.status==='pending'),[session]);
  async function save(url,method,body){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setError('');
    try{
      const updated=await api(url,{method,body:JSON.stringify({requestId:requestId(),revision:session.revision,...body})});
      if(body.advanceOnLastSet || body.chosenTargetLoad != null || updated.active_exercise_order!==session.active_exercise_order) {
        setSettling(true);
      }
      window.scrollTo(0,0);
      setSession(updated);
      return updated;
    }catch(e){
      window.scrollTo(0,0);
      setError(e.message);
      if(e.data?.current)setSession(e.data.current);
    }finally{inFlight.current=false;setBusy(false);}
  }
  function resolve(status,extra={}){
    return save(`/api/sessions/${session.id}/exercises/${current.id}/${status==='skipped'?'skip':'complete'}`,'POST',extra);
  }
  // Refresh on foregrounding and across midnight so an expired saved workout closes.
  useEffect(()=>{
    let disposed=false;
    const refresh=async()=>{
      if(inFlight.current||document.visibilityState==='hidden')return;
      try{
        const updated=await api(`/api/sessions/${initial.id}`);
        if(!disposed&&!inFlight.current)setSession(previous=>updated.revision>=previous.revision?updated:previous);
      }catch{} // Mutation errors remain explicit; a read retry must not discard local inputs.
    };
    const timer=setInterval(refresh,30000);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return()=>{disposed=true;clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
  },[initial.id]);
  if(session.status!=='in_progress')return <main><h1>Workout {session.status==='abandoned'?'cancelled':'completed'}</h1><p>Your recorded progress has been preserved. This workout is no longer in progress.</p><button className="primary full" onClick={onDone}>Return home</button></main>;
  const next=current?.sets.find(s=>s.status==='pending');
  const mode=current?.tracking_mode_snapshot;
  const props={session,exercise:current,save,onResolve:resolve};
  return <main className="workout">
    <WorkoutHeader session={session} current={current}/>
    {error&&<p className="error" role="alert">{error}</p>}
    {current ? <>
      {session.rest_ends_at && <Timer key={session.rest_ends_at} deadline={session.rest_ends_at}/>}
      <fieldset className="workout-controls" disabled={busy || settling} key={current.id}>
        {mode==='sets' ?
          <SetExercise key={`${next?.id}:${next?.target_load}:${current.chosen_target_load}`} next={next} {...props}/> :
          <div className="other-exercise">
            <h1>{current.name_snapshot}</h1>
            {mode==='total_reps'? <Pullups {...props}/> :
              current.sets.length>0 ? <Holds key={next?.id} next={next} {...props}/> : <Duration onResolve={resolve}/>}
          </div>}
        <details>
          <summary>Workout order · {current.sort_order} of {session.exercises.length}</summary>
          {session.exercises.map(x=><div className="rule" key={x.id}>{x.sort_order}. {x.name_snapshot} · {x.status}</div>)}
          <button className="plain full" onClick={()=>resolve('skipped')}>Skip to next exercise</button>
        </details>
      </fieldset>
      {mode==='sets' && current.load_basis_snapshot!=='none' &&
        <WeightChart exercise={current} visits={session.recentWork} today={session.performed_local_date}/>}
    </> : <section className="finish">
      <h1>Workout logged</h1>
      <button className="primary full" disabled={busy || settling} onClick={async()=>{
        const result=await save(`/api/sessions/${session.id}/complete`,'POST',{});
        if(result)onDone(result);
      }}>Finish workout</button>
    </section>}
    <ExitWorkout session={session} request={api} onHome={onDone} onConflict={setSession} disabled={busy}/>
  </main>;
}
function App(){
  const [today,setToday]=useState(null);
  const [session,setSession]=useState(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  async function loadToday(){setToday(await api('/api/today'));}
  async function home(result){
    setSession(null);setToday(null);
    setNotice(result?.status==='abandoned'?'Workout cancelled.':result?.status==='completed'?'Workout submitted.':result?.saved_for_later_at?'Saved for later. Resume today.':'');
    try{await loadToday();}catch(e){setError(e.message);}
  }
  useEffect(()=>{loadToday().catch(e=>setError(e.message));},[]);
  useEffect(()=>{
    if(session)return;
    const refresh=()=>{if(document.visibilityState!=='hidden')loadToday().catch(()=>{});};
    const timer=setInterval(refresh,30000);
    window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
    return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
  },[session]);
  async function open(id){
    try{
      const current=await api(`/api/sessions/${id}`);
      if(current.status!=='in_progress'){await home(current);return;}
      const resumed=await api(`/api/sessions/${id}/resume`,{method:'POST',body:JSON.stringify({requestId:requestId(),revision:current.revision})});
      if(resumed.status==='in_progress'){setSession(resumed);setNotice('');}else await home(resumed);
    }catch(e){if(e.data?.current?.status!=='in_progress'&&e.data?.current)await home(e.data.current);else setError(e.message);}
  }
  async function start(templateId){
    try{const x=await api('/api/sessions',{method:'POST',body:JSON.stringify({requestId:requestId(),templateId,performedDate:new Date().toLocaleDateString('en-CA'),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone})});setSession(x);setNotice('');}catch(e){setError(e.message);}
  }
  if(error)return <main><h1>Workout Tracker</h1><p className="error">{error}</p><button onClick={()=>location.reload()}>Retry</button></main>;
  if(session?.status==='in_progress')return <Workout initial={session} onDone={home}/>;
  if(!today)return <main><p>Loading…</p></main>;
  return <>{notice&&<p className="home-notice" role="status">{notice}</p>}<Today key={`${today.activeSessionId}:${today.recommendedTemplateId}`} today={today} onStart={start} onResume={open}/></>;
}
createRoot(document.getElementById('root')).render(<App/>);
