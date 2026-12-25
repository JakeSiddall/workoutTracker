import React from 'react';

function Cord({color}) {
  return <span className={'cord '+color.toLowerCase()}>{color}</span>;
}

export function ShoulderPreview({row}) {
  return <details className="shoulder-preview">
    <summary>{row.name} <small>· {row.shoulder.length} moves · ~5 min</small></summary>
    <p>One round of {row.min}–{row.max} reps each. Use both door belts and both pairs of cords.</p>
    {row.shoulder.map(item=><div className="between movement" key={item.name}>
      <span>{item.name} <small>· {item.height} level</small></span><Cord color={item.cord}/>
    </div>)}
  </details>;
}

export default function Shoulder({session,exercise,save,onResolve}) {
  const {shoulder,repMin,repMax}=exercise.prescription;
  const done=exercise.checked.length;
  const complete=done===shoulder.length;
  const url=`/api/sessions/${session.id}/exercises/${exercise.id}/shoulder`;
  return <section className="shoulder">
    <div className="eyebrow">Warm-up · ~5 min</div>
    <h1>{exercise.name_snapshot}</h1>
    <p>{repMin}–{repMax} easy reps each. Pause for two seconds, then return with control.</p>
    <details>
      <summary>Door belts &amp; cord setup</summary>
      <p>Fit one belt at eye level and one at knee level. Close and lock the door. Test each anchor before clipping in. Keep children clear.</p>
      <p>Cross the pair into an X. Yellow is 10 lb and purple is 7 lb. Use less tension or practice unloaded as needed. Skip painful movements.</p>
      <a href="https://crossoversymmetry.com/pages/attachments-setup" target="_blank" rel="noreferrer">Door belt installation guide</a>
    </details>
    {shoulder.map(({name,height,cord,cue},i)=>{
      const checked=exercise.checked.includes(i+1);
      return <React.Fragment key={name}>
        {height!==shoulder[i-1]?.height && <h2 className="eyebrow">{height} level</h2>}
        <label className="drill">
          <input type="checkbox" aria-label={name} checked={checked}
            onChange={e=>save(url,'PUT',{position:i+1,done:e.target.checked})}/>
          <span>{name}</span><Cord color={cord}/>
          <small>{cue}</small>
        </label>
      </React.Fragment>;
    })}
    <button type="button" className={'full '+(complete?'primary':'plain')}
      onClick={()=>onResolve(complete?'completed':'skipped')}>
      {complete?'Complete warm-up':done?'Skip remaining moves':'Skip shoulder warm-up'}
    </button>
    <p role="status">{done} of {shoulder.length} checked · {complete?'Ready to continue':'Check all seven for weekly credit'}</p>
  </section>;
}
