// Store one activation sequence and one circuit in the catalog. Expand only
// when previewing or starting a workout, never when reading a saved session.
const band = ['Blue band', 'Bodyweight'];
const unbanded = ['Bodyweight', 'Blue band'];
const activation = ['lateral-step','cowboy-walk','drop-step'];
const circuit = ['hip-march','plank-clam','plank-raise','pallof'];
const finishers = {
  'flex-a':['hip-march','plank-clam'],
  'flex-b':['lateral-step','pallof'],
  'flex-c':['plank-raise']
};
const movements = {
  'lateral-step':['Lateral step',10,10,'steps/way',band,'Band above the knees. Take small steps in each direction.'],
  'cowboy-walk':['Cowboy walk',20,20,'steps',band,'Walk forward with a wide stance and steady band tension.'],
  'drop-step':['Drop step',10,10,'steps',band,'Check the space behind you. Step backward and out, alternating feet.'],
  'hip-march':['Seated hip flexor march',8,12,'reps/side',unbanded,'Sit tall. Raise one knee at a time, pause for two seconds and lower slowly.'],
  'plank-clam':['Side plank clamshell',7,7,'reps/side',unbanded,'Start on bent knees. Keep feet together and hips stacked as the top knee opens.'],
  'plank-raise':['Plank with alternating leg raises',7,7,'reps/side',unbanded,'Hold a forearm plank. Lift one foot slightly and keep your hips level.'],
  pallof:['Pallof press',10,10,'reps/side',['Purple cord','Yellow cord','Cable'],'Stand sideways to a secure chest-high anchor. Press straight out and pause without turning.']
};

export function installHipCore(db,label) {
  db.prepare('INSERT OR IGNORE INTO workout_templates(id,name,plan_label,sort_order) VALUES (?,?,?,5)')
    .run('hip-core','Hip & Core',label);
  const exercise=db.prepare("INSERT OR IGNORE INTO exercises(id,name,tracking_mode,load_basis) VALUES (?,?,'sets','none')");
  const rx=db.prepare(`INSERT OR IGNORE INTO template_exercises
    (id,template_id,exercise_id,sort_order,work_set_count,rep_min,rep_max) VALUES (?,'hip-core',?,?,1,?,?)`);
  for(const [i,id] of [...activation,...circuit].entries()) {
    const [name,min,max]=movements[id];
    exercise.run(id,name);
    rx.run('hip-core-'+id,id,i+1,min,max);
  }
}

export function hipCoreRows(template,rows,catalog,rounds=2) {
  const extra=finishers[template];
  if(template!=='hip-core' && template!=='primer' && !extra) return rows;
  const result=extra ? [...rows] : [];
  function add(id,block,sets=1) {
    const [,,,unit,equipment,cue]=movements[id];
    result.push({...catalog.find(row=>row.exercise_id===id),sort_order:result.length+1,work_set_count:sets,
      hipCore:{block,unit,equipment,cue}});
  }
  if(extra) {
    // The existing knee raises are the first half of C's pair.
    if(template==='flex-c') {
      const knees=result.find(row=>row.exercise_id==='knee-raise');
      if(knees) knees.hipCore={block:'Finisher',unit:'reps'};
    }
    for(const id of extra) add(id,'Finisher',id==='lateral-step'?1:2);
  } else {
    for(const id of activation) add(id,'Activation');
    if(template==='primer') {
      for(const id of ['hip-march','plank-clam','pallof']) add(id,'Primer core');
    } else {
      for(let n=1;n<=rounds;n++) for(const id of circuit) add(id,'Round '+n);
    }
  }
  return result;
}

// Count one whole circuit or both integrated movements, once per submission.
// Group by snapshotted block so two incomplete rounds cannot combine.
export function hipCoreCount(db,weekStart,date) {
  return db.prepare(`SELECT COUNT(DISTINCT session_id) AS n FROM (
    SELECT s.id AS session_id, json_extract(e.prescription_snapshot,'$.hipCore.block') AS block
    FROM sessions s JOIN session_exercises e ON e.session_id=s.id JOIN sets w ON w.session_exercise_id=e.id
    WHERE s.status='completed' AND s.performed_local_date BETWEEN ? AND ?
      AND e.record_kind='performed' AND w.kind='work' AND w.status='completed' AND w.actual_reps>0
      AND block IN ('Finisher','Round 1','Round 2','Primer core')
    GROUP BY s.id,block
    HAVING COUNT(DISTINCT e.exercise_id) = CASE block WHEN 'Finisher' THEN 2 WHEN 'Primer core' THEN 3 ELSE ? END
  )`).get(weekStart,date,circuit.length).n;
}
