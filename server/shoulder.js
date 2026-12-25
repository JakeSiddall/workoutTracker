// The whole block is one stop in the runner. Snapshot cues and cord choices
// with the session so a future plan change cannot reinterpret past checkmarks.
const drills = [
  ['Crossover row','Eye','Yellow','Face the door. Pull your elbows back alongside your ribs.'],
  ['Reverse fly','Eye','Purple','Face the door. Open your arms into a T with soft elbows.'],
  ['Lat pulldown','Eye','Yellow','Face the door. Hinge slightly and sweep your hands toward your hips.'],
  ['90/90 external rotation','Knee','Purple','Face the door. Row with elbows bent, then rotate your forearms upright.'],
  ['Scaption','Knee','Purple','Face away. Raise your arms slightly forward of your sides, thumbs up.'],
  ['Incline Plus','Knee','Yellow','Face away. Press diagonally up, then reach forward through your shoulder blades.'],
  ['Victory','Knee','Purple','Face the door. Raise your arms into a wide V without arching your back.']
].map(([name,height,cord,cue])=>({name,height,cord,cue}));

export function installPrimer(db,label) {
  db.prepare(`INSERT OR IGNORE INTO workout_templates(id,name,plan_label,sort_order)
    VALUES ('primer','Primer',?,6)`).run(label);
  db.prepare(`INSERT OR IGNORE INTO exercises(id,name,tracking_mode,load_basis)
    VALUES ('shoulder-activation','Shoulder Activation','sets','none')`).run();
  db.prepare(`INSERT OR IGNORE INTO template_exercises(id,template_id,exercise_id,sort_order,rep_min,rep_max)
    VALUES ('primer-shoulders','primer','shoulder-activation',1,5,8)`).run();
}

export function withShoulders(rows,block,position) {
  return [...rows.slice(0,position),{...block,shoulder:drills},...rows.slice(position)]
    .map((row,i)=>({...row,sort_order:i+1}));
}

export function shoulderCount(db,weekStart,date) {
  return db.prepare(`SELECT COUNT(DISTINCT s.id) AS n
    FROM sessions s JOIN session_exercises e ON e.session_id=s.id
    WHERE s.status='completed' AND s.performed_local_date BETWEEN ? AND ?
      AND e.exercise_id='shoulder-activation' AND e.record_kind='performed' AND e.status='completed'
      AND (SELECT COUNT(*) FROM shoulder_checks WHERE session_exercise_id=e.id)
        = json_array_length(e.prescription_snapshot,'$.shoulder')`).get(weekStart,date).n;
}
