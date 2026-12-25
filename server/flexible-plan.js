import {localDate} from './session-lifecycle.js';
import {installHipCore,hipCoreCount} from './hip-core.js';
import {installPrimer,shoulderCount} from './shoulder.js';

export const flexiblePlanLabel = 'Flexible strength';
const primary = {'strength-a':'flex-a', 'strength-c':'flex-b', 'flex-a':'flex-a', 'flex-b':'flex-b'};
const routines = [
  ['flex-a', 'Strength A', ['a-bench','a-rdl','a-pullups','a-calf']],
  ['flex-b', 'Strength B', ['c-trap','c-ohp','c-row','c-pushups']],
  ['flex-c', 'Strength C', ['close-grip','chinups','a-calf','knee-raise']],
  ['knee-pt', 'Knee PT', []]
];

// Keep the old IDs and prescription rows intact. Copy existing settings only
// when creating a new template, so a restart never resets user preferences.
export function installPlan(db) {
  const template = db.prepare(`INSERT INTO workout_templates(id,name,plan_label,sort_order) VALUES (?,?,?,?)`);
  const insert = db.prepare(`INSERT INTO template_exercises
    (id,template_id,exercise_id,sort_order,work_set_count,rep_min,rep_max,total_rep_target,
     duration_min_seconds,rest_seconds,increment,warmup_enabled,optional_final_ramp)
    VALUES (@id,@template,@exercise_id,@position,@work_set_count,@rep_min,@rep_max,@total_rep_target,
            @duration_min_seconds,@rest_seconds,@increment,@warmup_enabled,@optional_final_ramp)`);
  const defaults = {work_set_count:null,rep_min:null,rep_max:null,total_rep_target:null,
    duration_min_seconds:null,rest_seconds:null,increment:null,warmup_enabled:0,optional_final_ramp:0};
  const additions = {
    wall:{work_set_count:3,duration_min_seconds:60},
    goblet:{work_set_count:3,rep_min:8,rep_max:12},
    'close-grip':{work_set_count:3,rep_min:6,rep_max:10,rest_seconds:150,increment:5,warmup_enabled:1,optional_final_ramp:1},
    chinups:{rest_seconds:90},
    'knee-raise':{work_set_count:2,rep_min:8,rep_max:15,rest_seconds:60}
  };
  for (const [i,[id,name,lifts]] of routines.entries()) {
    if (db.prepare('SELECT 1 FROM workout_templates WHERE id=?').get(id)) continue;
    template.run(id,name,flexiblePlanLabel,i+1);
    for (const [j,key] of ['wall','goblet',...lifts].entries()) {
      const rx = additions[key] ?? db.prepare('SELECT * FROM template_exercises WHERE id=?').get(key);
      if (!rx) throw new Error('Missing exercise prescription ' + key);
      const overrides = id==='flex-c' && key==='a-calf' ? {rep_min:12} : {};
      insert.run({...defaults,exercise_id:key,...rx,...overrides,id:id+'-'+key,template:id,position:j+1});
    }
  }
  installHipCore(db,flexiblePlanLabel);
  installPrimer(db,flexiblePlanLabel);
}

export function supportsExpress(templateId) {
  return ['flex-a','flex-b','flex-c'].includes(templateId);
}

export function expressRows(rows,includeShoulders=false) {
  // Keep PT and warm-ups. Drop accessories and shorten the main lifts.
  return rows.filter(row=>(includeShoulders || !row.shoulder) && !row.hipCore && !['calf','pushups','knee-raise'].includes(row.exercise_id))
    .map((row,i)=>({...row,sort_order:i+1,
      work_set_count:row.work_set_count && !['wall','goblet'].includes(row.exercise_id)
        ? Math.min(2,row.work_set_count) : row.work_set_count}));
}

export function calendarDay(instant, timezone) {
  try {
    if (typeof timezone === 'string' && timezone) return localDate(instant,timezone);
  } catch { /* invalid timezone */ }
  throw Object.assign(new Error('Invalid timezone'),{status:400});
}

export function planProgress(db, date) {
  const monday = new Date(date+'T00:00:00Z');
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay()+6)%7);
  const weekStart = monday.toISOString().slice(0,10);
  // A workout can expire or finish with only PT (or only warm-ups).
  // Rotate only when the user actually performed strength work.
  const lifts = db.prepare(`
    SELECT s.template_id, s.performed_local_date AS day
    FROM sessions s WHERE s.status='completed' AND s.performed_local_date<=?
      AND s.template_id IN ('strength-a','strength-c','flex-a','flex-b','flex-c')
      AND EXISTS (
        SELECT 1 FROM session_exercises e WHERE e.session_id=s.id AND e.record_kind='performed'
          AND e.exercise_id NOT IN ('wall','goblet','pt','shoulder-activation')
          AND json_extract(e.prescription_snapshot,'$.hipCore') IS NULL
          AND (e.actual_total_reps>0 OR EXISTS (
            SELECT 1 FROM sets w WHERE w.session_exercise_id=e.id AND w.kind='work'
              AND w.status='completed' AND w.actual_reps>0)))
    ORDER BY s.performed_local_date DESC, s.performed_at_utc DESC, s.created_at DESC, s.rowid DESC
  `).all(date);
  const last = lifts.find(x=>primary[x.template_id]);
  const week = lifts.filter(x=>x.day>=weekStart);
  const completed = new Set(week.map(x=>primary[x.template_id] ?? x.template_id));
  const optional = completed.has('flex-a') && completed.has('flex-b') && !completed.has('flex-c');
  const recommendedTemplateId = optional ? 'flex-c' : primary[last?.template_id]==='flex-a' ? 'flex-b' : 'flex-a';

  const ptDays = db.prepare(`
    SELECT s.performed_local_date AS day
    FROM sessions s JOIN session_exercises e ON e.session_id=s.id JOIN sets w ON w.session_exercise_id=e.id
    WHERE s.status='completed' AND s.performed_local_date BETWEEN ? AND ?
      AND e.record_kind='performed' AND e.exercise_id IN ('wall','goblet')
      AND w.kind='work' AND w.status='completed'
    GROUP BY s.performed_local_date
    HAVING SUM(CASE WHEN e.exercise_id='wall' AND w.actual_duration_seconds>0 THEN 1 ELSE 0 END)>=3
       AND SUM(CASE WHEN e.exercise_id='goblet' AND w.actual_reps>0 THEN 1 ELSE 0 END)>=3
    ORDER BY day
  `).all(weekStart,date).map(row=>row.day);
  const stretches = db.prepare('SELECT slot FROM quad_stretches WHERE day=? ORDER BY slot').all(date).map(row=>row.slot);
  return {date,weekStart,ptDays,hipCoreCount:hipCoreCount(db,weekStart,date),
    shoulderCount:shoulderCount(db,weekStart,date),stretches,strengthCount:week.length,recommendedTemplateId};
}

export function recordStretch(db, instant, {day,timezone,slot,done,requestId}) {
  if (!Number.isInteger(slot) || slot<1 || slot>3 || typeof done!=='boolean' ||
      typeof requestId!=='string' || !requestId.trim()) {
    throw Object.assign(new Error('Invalid stretch entry'),{status:400});
  }
  const receipt = JSON.stringify({day,timezone,slot,done});
  return db.transaction(()=>{
    const prior = db.prepare('SELECT response_json FROM mutation_requests WHERE request_id=?').get(requestId);
    if (prior) {
      if (prior.response_json!==receipt) throw Object.assign(new Error('Request already used'),{status:409});
      return JSON.parse(receipt);
    }
    if (day!==calendarDay(instant,timezone)) throw Object.assign(new Error('Day changed. Refresh Today.'),{status:409});
    if (done) db.prepare('INSERT OR IGNORE INTO quad_stretches(day,slot,logged_at) VALUES (?,?,?)').run(day,slot,instant.toISOString());
    else db.prepare('DELETE FROM quad_stretches WHERE day=? AND slot=?').run(day,slot);
    db.prepare('INSERT INTO mutation_requests(request_id,response_json,created_at) VALUES (?,?,?)')
      .run(requestId,receipt,instant.toISOString());
    return JSON.parse(receipt);
  })();
}
