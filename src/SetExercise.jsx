import React, {useState} from 'react';
import {LastWeight} from './RecentWork.jsx';
import {loadCue, previewWorkWeight} from './workout-display.js';

export function Check() {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="m5 12 4 4L19 6"/>
  </svg>;
}

function Value({label, unit, value, onChange, integer = false}) {
  const length = String(value).length;
  return <label className="set-value">
    <input aria-label={label} type="number" disabled={!onChange} required min="0" step={integer ? 1 : 'any'}
      inputMode={integer ? 'numeric' : 'decimal'} value={value} placeholder="—"
      style={{width: `${Math.max(1, length) + 0.3}ch`, fontSize: `${Math.min(14, 48 / Math.max(1, length))}cqw`}}
      onFocus={event => event.target.select()} onChange={event => onChange(event.target.value)}/>
    <span>{unit}</span>
  </label>;
}

function repRange(set) {
  return set.target_rep_min === set.target_rep_max
    ? set.target_rep_min : `${set.target_rep_min}–${set.target_rep_max}`;
}

function WarmupSettings({exercise, save, url, workStarted}) {
  const p = exercise.prescription;
  const [bar, setBar] = useState(p.barWeight ?? '');
  const [minimum, setMinimum] = useState(p.equipmentMin ?? '');
  const [step, setStep] = useState(p.loadStep ?? '');
  const [enabled, setEnabled] = useState(p.warmupEnabled);
  const [ramp, setRamp] = useState(p.optionalFinalRamp);
  return <details className="equipment-settings">
    <summary>Warm-up settings</summary>
    <p className="muted">Enter total weights including the bar. {workStarted
      ? 'Work sets have started. New warm-ups will appear next workout.'
      : 'These settings also apply to future workouts.'}</p>
    <div className="fields">
      <label>Bar weight · {exercise.unit_snapshot}
        <input type="number" inputMode="decimal" min="0" step="0.5" value={bar} onChange={e => setBar(e.target.value)}/>
      </label>
      <label>Lightest total warm-up · {exercise.unit_snapshot}
        <input type="number" inputMode="decimal" min="0" step="0.5" value={minimum} onChange={e => setMinimum(e.target.value)}/>
      </label>
    </div>
    <label>Practical total-load increment · {exercise.unit_snapshot}
      <input type="number" inputMode="decimal" min="0.5" step="0.5" value={step} onChange={e => setStep(e.target.value)}/>
    </label>
    <label className="check"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)}/>
      <span>Generate warm-up sets for this exercise</span>
    </label>
    <label className="check"><input type="checkbox" checked={ramp} disabled={!enabled} onChange={e => setRamp(e.target.checked)}/>
      <span>Add the final 85% ramp</span>
    </label>
    <button disabled={[bar, minimum, step].includes('')} onClick={() => save(url + '/warmup-settings', 'PATCH', {
      barWeight: Number(bar), equipmentMinimum: Number(minimum), loadStep: Number(step),
      warmupEnabled: enabled, optionalFinalRamp: ramp
    })}>Save warm-up settings</button>
  </details>;
}

function ChooseWorkWeight({exercise, url, save, weight, setWeight, preview}) {
  const loads = (preview ?? []).filter(s => s.kind === 'warmup' && s.status === 'pending').map(s => s.target_load);
  const apply = skipWarmups => save(url + '/target', 'PATCH', {chosenTargetLoad: Number(weight), skipWarmups});
  return <>
    <div className="set-focus">
      <div className="set-values single">
        <Value label={`Work weight in ${exercise.unit_snapshot}`} unit={exercise.unit_snapshot} value={weight} onChange={setWeight}/>
      </div>
      <div className="muted" role="status">
        {!preview ? 'Enter your work weight to preview warm-ups.' : loads.length
          ? `Warm-ups · ${loads.join(' → ')} ${exercise.unit_snapshot}`
          : 'No more warm-ups below this target.'}
      </div>
    </div>
    <button className="primary full log-set" disabled={!preview} onClick={() => apply(false)}>
      {preview && !loads.length ? 'Start work sets' : 'Start warm-ups'}
    </button>
    {loads.length > 0 && <button className="plain full" onClick={() => apply(true)}>Go straight to work sets</button>}
  </>;
}

function validSet(weight, reps) {
  return weight !== '' && Number(weight) >= 0 && reps !== '' && Number(reps) >= 0 && Number.isInteger(Number(reps));
}

function ManualWarmup({exercise, save, url}) {
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const valid = validSet(weight, reps);
  async function log() {
    const saved = await save(url + '/warmups', 'POST', {actualLoad: Number(weight), actualReps: Number(reps)});
    if (saved) {
      setWeight('');
      setReps('');
    }
  }
  return <details>
    <summary>Log a warm-up manually</summary>
    <div className="fields">
      <label>Warm-up weight · {exercise.unit_snapshot}
        <input type="number" inputMode="decimal" min="0" step="any" value={weight} onChange={e => setWeight(e.target.value)}/>
      </label>
      <label>Warm-up reps
        <input type="number" inputMode="numeric" min="0" step="1" value={reps} onChange={e => setReps(e.target.value)}/>
      </label>
    </div>
    <button className="full" disabled={!valid} onClick={log}>Log warm-up</button>
  </details>;
}

function WorkWeight({url, exercise, save, weight, setWeight, preview}) {
  const reset = () => setWeight(exercise.chosen_target_load ?? '');
  return <details onToggle={e => { if (!e.currentTarget.open) reset(); }}>
    <summary>Work weight</summary>
    <label>Weight for remaining sets · {exercise.unit_snapshot}
      <span className="inline">
        <input type="number" inputMode="decimal" min="0" step="any" value={weight} onChange={e => setWeight(e.target.value)}/>
        <button disabled={weight === '' || Number(weight) < 0}
          onClick={() => save(url + '/target', 'PATCH', {chosenTargetLoad: Number(weight)})}>Apply</button>
      </span>
    </label>
    {preview && <div role="status">
      {preview.kind === 'warmup' ? 'Warm-up' : 'Work set'} preview · {preview.target_load} {exercise.unit_snapshot} × {repRange(preview)} reps
      <button className="plain" onClick={reset}>Cancel</button>
    </div>}
    {exercise.suggestion_load != null && <p className="muted">Suggested {exercise.suggestion_load} {exercise.unit_snapshot}</p>}
    {exercise.exercise_id === 'goblet' && <p className="muted">Choose your load. No automatic load progression.</p>}
  </details>;
}

export default function SetExercise({session, exercise, next: savedNext, save, onResolve}) {
  const bodyweight = exercise.load_basis_snapshot === 'none';
  const core = exercise.prescription.hipCore;
  const unit = core?.unit ?? 'reps';
  const [equipment,setEquipment] = useState(()=>{
    if(!core?.equipment) return undefined;
    const previous=session.exercises.filter(e=>e.exercise_id===exercise.exercise_id)
      .flatMap(e=>e.sets).findLast(s=>s.equipment);
    return previous?.equipment ?? core.equipment[0];
  });
  const previousWork = exercise.sets.findLast(s => s.kind === 'work' && s.status === 'completed');
  const [actualWeight, setWeight] = useState(savedNext?.target_load ?? previousWork?.actual_load ?? '');
  const [actualReps, setReps] = useState(savedNext?.target_rep_min ?? '');
  const [rir, setRir] = useState('');
  const [workWeight, setWorkWeight] = useState(exercise.chosen_target_load ?? '');
  const preview = previewWorkWeight(exercise, workWeight);
  const sets = preview ?? exercise.sets;
  const next = preview ? sets.find(s => s.status === 'pending') : savedNext;
  if (!next) return <><h1>{exercise.name_snapshot}</h1>
    <button className="primary full" onClick={() => onResolve('completed')}>Complete exercise</button></>;

  const warmup = next.kind === 'warmup';
  const group = sets.filter(s => s.kind === next.kind);
  const weight = preview ? next.target_load : actualWeight;
  const reps = preview ? next.target_rep_min : actualReps;
  const [cue, total] = loadCue(exercise, weight);
  const url = `/api/sessions/${session.id}/sets/${savedNext.id}`;
  const exerciseUrl = `/api/sessions/${session.id}/exercises/${exercise.id}`;
  const supportsWarmups = exercise.load_basis_snapshot === 'external_total' && exercise.exercise_id !== 'goblet';
  const workStarted = exercise.sets.some(s => s.kind === 'work' && s.status !== 'pending');
  const needsTarget = supportsWarmups && exercise.chosen_target_load == null && exercise.prescription.warmupEnabled &&
    !workStarted && savedNext.kind === 'work';
  const valid = validSet(bodyweight ? 0 : weight, reps);

  return <>
    <div className="set-focus">
      <div className="eyebrow">{needsTarget ? 'Choose work weight' : <>
        {core?.block ?? (warmup ? 'Warm-up' : 'Work set')}
        {(!core || group.length>1) && ` ${group.indexOf(next) + 1} of ${group.length}`}
        {' · Target '}{repRange(next)} {next.target_rep_max === 1 ? 'rep' : unit}</>}</div>
      <h1>{exercise.name_snapshot}{exercise.prescription.optional && <small> · Optional</small>}</h1>
      {core?.cue && <p className="core-cue">{core.cue}</p>}
      {!bodyweight && <LastWeight exercise={exercise} visits={session.recentWork} today={session.performed_local_date}/>}
    </div>
    {needsTarget ? <ChooseWorkWeight exercise={exercise} url={exerciseUrl} save={save}
      weight={workWeight} setWeight={setWorkWeight} preview={preview}/> : <>
      <div className="set-focus">
        <div className={bodyweight ? 'set-values single' : 'set-values'}>
          {!bodyweight && <>
            <Value label={`Actual weight in ${exercise.unit_snapshot}`} unit={exercise.unit_snapshot} value={weight} onChange={preview ? null : setWeight}/>
            <span aria-hidden="true">×</span>
          </>}
          <Value label={'Actual '+unit} unit={unit} value={reps} onChange={preview ? null : setReps} integer/>
        </div>
        {core?.equipment ? <label className="equipment-choice">Equipment used
          <select value={equipment} onChange={event=>setEquipment(event.target.value)}>
            {core.equipment.map(option=><option key={option}>{option}</option>)}
          </select>
        </label> : <div className="load-cue">
          <strong>{cue}</strong>{total && <small>{total}</small>}
        </div>}
      </div>
      <button className="primary full log-set" disabled={!!preview || !valid} onClick={() => save(url + '/log', 'POST', {
        actualLoad: bodyweight ? 0 : Number(weight), actualReps: Number(reps), equipment,
        rir: rir === '' ? null : Number(rir), advanceOnLastSet: true
      })}>{preview ? 'Apply work weight to log' : <><Check/> {warmup ? 'Log warm-up' : 'Log set'}</>}</button>
      {!bodyweight && <WorkWeight url={exerciseUrl} exercise={exercise} save={save}
        weight={workWeight} setWeight={setWorkWeight} preview={preview && next}/>}
    </>}
    {supportsWarmups && <WarmupSettings exercise={exercise} save={save} url={exerciseUrl} workStarted={workStarted}/>}
    {supportsWarmups && !workStarted && (needsTarget || (!warmup && !preview)) &&
      <ManualWarmup exercise={exercise} save={save} url={exerciseUrl}/>}
    <details>
      <summary>{needsTarget ? 'Today’s sets' : <>Set options{rir !== '' && ` · RIR ${rir}`} &amp; today’s sets</>}</summary>
      {!needsTarget && <>
        <label>Reps in reserve · optional
          <select value={rir} onChange={e => setRir(e.target.value)}>
            <option value="">Not recorded</option>
            {[0,1,2,3].map(x => <option key={x}>{x}</option>)}
          </select>
        </label>
        <button className="plain full" disabled={!!preview} onClick={() => save(url + '/skip', 'POST', {advanceOnLastSet: true})}>Skip set</button>
      </>}
      {sets.map(s => <div className="setrow" key={s.id}>
        <span>{s.kind === 'warmup' ? 'Warm-up' : `Work set ${s.prescribed_set_ordinal}`}
          {s.target_rep_min != null && <small>{!bodyweight && `${s.target_load ?? '—'} ${exercise.unit_snapshot} × `}{repRange(s)} {unit}</small>}
        </span>
        <span>{s.status === 'completed' ? `✓ ${bodyweight ? '' : s.actual_load + ' × '}${s.actual_reps}${s.equipment?' · '+s.equipment:''}`
          : s.status === 'skipped' ? 'Skipped' : s.id === next.id ? 'Next' : '—'}</span>
      </div>)}
    </details>
  </>;
}
