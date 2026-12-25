import {flexiblePlanLabel, installPlan, supportsExpress, expressRows, planProgress, calendarDay, recordStretch} from './flexible-plan.js';
import { prospectiveRoutine } from './ac-routines.js';
import {hipCoreRows} from './hip-core.js';
import {withShoulders} from './shoulder.js';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { generateWarmups } from '../shared/warmups.js';
import { expireUnfinishedSessions, finalizeSession, validateSessionCalendar } from './session-lifecycle.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const now = () => new Date().toISOString();
const uid = (prefix) => `${prefix}-${randomUUID()}`;
const json = (value) => JSON.stringify(value);
const clocks = new WeakMap();
const instant = db => (clocks.get(db) || (() => new Date()))();
export const finalizeExpiredSessions = db => expireUnfinishedSessions(db, instant(db));

const exerciseSeed = [
  ['close-grip','Close-grip bench press','sets','external_total','lb',45,45,5,1,1],
  ['chinups','Chin-ups','total_reps','added_bodyweight','lb',null,0,5,0,0],
  ['knee-raise','Hanging knee raises','sets','none',null,null,null,null,0,0],
  ['wall','Wall squat','duration','none',null,null,null,null,0,0],
  ['goblet','Goblet squat','sets','external_total','lb',null,null,null,0,0],
  ['bench','Bench press','sets','external_total','lb',45,45,5,1,1],
  ['rdl','Romanian deadlift','sets','external_total','lb',45,45,5,1,1],
  ['pullups','Pull-ups','total_reps','added_bodyweight','lb',null,0,5,0,0],
  ['pt','Knee / PT','duration','none',null,null,null,null,0,0],
  ['calf','Calf raise','sets','external_total','lb',null,null,10,0,0],
  ['trapbar','Trap-bar squat','sets','external_total','lb',52,72,10,1,1],
  ['ohp','Overhead press','sets','external_total','lb',45,45,5,1,1],
  ['row','Barbell row','sets','external_total','lb',45,45,5,0,0],
  ['hip','Hip thrust / glute bridge','sets','external_total','lb',null,null,10,0,0],
  ['pushups','Push-ups','sets','none',null,null,null,null,0,0]
];

const templateSeed = [
  ['strength-a','Strength A',1], ['strength-c','Strength C',2]
];

const prescriptions = [
  ['a-bench','strength-a','bench',1,3,5,6,null,null,null,165,5,1,1],
  ['a-rdl','strength-a','rdl',2,3,6,8,null,null,null,165,10,1,1],
  ['a-pullups','strength-a','pullups',3,null,null,null,null,null,null,90,null,0,0],
  ['a-pt','strength-a','pt',4,null,null,null,null,480,600,null,null,0,0],
  ['a-calf','strength-a','calf',5,2,10,15,null,null,null,90,10,0,0],
  ['c-pt','strength-c','pt',1,null,null,null,null,480,600,null,null,0,0],
  ['c-trap','strength-c','trapbar',2,3,5,6,null,null,null,165,10,1,1],
  ['c-ohp','strength-c','ohp',3,3,5,6,null,null,null,150,5,1,1],
  ['c-row','strength-c','row',4,3,6,8,null,null,null,120,5,0,0],
  ['c-hip','strength-c','hip',5,2,8,12,null,null,null,105,10,0,0],
  ['c-pushups','strength-c','pushups',6,2,8,15,null,null,null,90,null,0,0]
];

export function openDatabase(filename = process.env.WORKOUT_DB || path.join(process.cwd(), 'data', 'workouts.sqlite'), {clock = () => new Date()} = {}) {
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(fs.readFileSync(path.join(here, 'schema.sql'), 'utf8'));
  clocks.set(db, clock);
  // Additive migration: existing databases and previous app versions remain readable.
  db.transaction(() => {
    if (!db.prepare('PRAGMA table_info(sessions)').all().some(column => column.name === 'saved_for_later_at')) {
      db.exec('ALTER TABLE sessions ADD COLUMN saved_for_later_at TEXT');
    }
  })();
  migrateSchema(db);
  seed(db);
  finalizeExpiredSessions(db);
  db.transaction(() => {
    if (migrateSeedDefaults(db)) migrateUnstartedTrapBarSnapshots(db);
    installPlan(db);
  })();
  return db;
}

function migrateSchema(db) {
  for (const name of ['target_duration_seconds', 'actual_duration_seconds']) {
    if (!db.prepare('PRAGMA table_info(sets)').all().some(c => c.name === name))
      db.exec(`ALTER TABLE sets ADD COLUMN ${name} INTEGER`);
  }
  const columns = db.prepare("PRAGMA table_info('exercises')").all();
  if (!columns.some((column) => column.name === 'bar_weight')) db.exec('ALTER TABLE exercises ADD COLUMN bar_weight REAL');
}

function seed(db) {
  const tx = db.transaction(() => {
    db.prepare('INSERT OR IGNORE INTO app_settings(id,active_plan_label) VALUES (1,?)').run(flexiblePlanLabel);
    const insertExercise = db.prepare(`INSERT OR IGNORE INTO exercises
      (id,name,tracking_mode,load_basis,unit,bar_weight,equipment_min,load_step,warmup_default,optional_final_ramp)
      VALUES (?,?,?,?,?,?,?,?,?,?)`);
    exerciseSeed.forEach((row) => insertExercise.run(...row));
    const insertTemplate = db.prepare(`INSERT OR IGNORE INTO workout_templates
      (id,name,plan_label,active,archived,sort_order) VALUES (?,?, 'A / C rotation',1,0,?)`);
    templateSeed.forEach((row) => insertTemplate.run(...row));
    const insertRx = db.prepare(`INSERT OR IGNORE INTO template_exercises
      (id,template_id,exercise_id,sort_order,work_set_count,rep_min,rep_max,total_rep_target,duration_min_seconds,duration_max_seconds,rest_seconds,increment,warmup_enabled,optional_final_ramp)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    prescriptions.forEach((row) => insertRx.run(...row));
  });
  tx();
}

function migrateSeedDefaults(db) {
  db.prepare(`UPDATE exercises SET bar_weight=45 WHERE id IN ('bench','rdl','ohp','row')
    AND bar_weight IS NULL AND equipment_min=45`).run();
  const legacy = db.prepare(`SELECT id FROM exercises WHERE id='trapbar' AND name='Trap-bar deadlift'
    AND bar_weight IS NULL AND equipment_min IS NULL AND load_step=10 AND warmup_default=0 AND optional_final_ramp=0`).get();
  if (!legacy) return false;
  db.transaction(() => {
    db.prepare(`UPDATE exercises SET name='Trap-bar squat',bar_weight=52,equipment_min=72,load_step=10,
      warmup_default=1,optional_final_ramp=1 WHERE id='trapbar'`).run();
    db.prepare(`UPDATE template_exercises SET warmup_enabled=1,optional_final_ramp=1
      WHERE id='c-trap' AND exercise_id='trapbar' AND warmup_enabled=0 AND optional_final_ramp=0`).run();
  })();
  return true;
}

function migrateUnstartedTrapBarSnapshots(db) {
  const rows = db.prepare(`SELECT se.* FROM session_exercises se JOIN sessions s ON s.id=se.session_id
    WHERE s.status='in_progress' AND se.exercise_id='trapbar' AND se.status='pending'`).all();
  for (const row of rows) {
    const resolved = db.prepare("SELECT 1 FROM sets WHERE session_exercise_id=? AND status!='pending'").get(row.id);
    if (resolved) continue;
    const prescription = JSON.parse(row.prescription_snapshot);
    if (row.name_snapshot !== 'Trap-bar deadlift' || prescription.barWeight != null || prescription.equipmentMin != null || prescription.loadStep !== 10 || prescription.warmupEnabled !== false || prescription.optionalFinalRamp !== false) continue;
    Object.assign(prescription, {barWeight:52,equipmentMin:72,loadStep:10,warmupEnabled:true,optionalFinalRamp:true});
    db.prepare('UPDATE session_exercises SET prescription_snapshot=? WHERE id=?').run(json(prescription),row.id);
    rebuildPendingSets(db,row.id,prescription,row.chosen_target_load);
    db.prepare('UPDATE sessions SET revision=revision+1,updated_at=? WHERE id=?').run(now(),row.session_id);
  }
}

export function getToday(db, timezone='America/Los_Angeles') {
  finalizeExpiredSessions(db);
  const date = calendarDay(instant(db),timezone);
  // Resolve the original default at read time to preserve every pre-upgrade row.
  const label = db.prepare('SELECT active_plan_label FROM app_settings WHERE id=1').get().active_plan_label;
  const templates = db.prepare(`SELECT * FROM workout_templates WHERE active=1 AND archived=0
    AND plan_label=? ORDER BY sort_order`).all(label==='A / C rotation' ? flexiblePlanLabel : label)
    .map(t => {
      const rows = routineRows(db,t.id);
      const preview = items => items.map(e=>({name:e.name,sets:e.work_set_count,hipCore:e.hipCore,shoulder:e.shoulder,
        min:e.rep_min,max:e.rep_max,hold:e.duration_min_seconds,total:e.total_rep_target,optional:e.exercise_id==='pushups'}));
      return {...t,exercises:rows.map(e=>e.name),full:preview(rows),
        express:supportsExpress(t.id) ? preview(expressRows(rows)) : null,
        expressWithShoulders:supportsExpress(t.id) ? preview(expressRows(rows,true)) : null};
    });
  const progress = planProgress(db,date);
  const active = db.prepare(`SELECT id,template_name_snapshot FROM sessions WHERE status='in_progress'`).get();
  const recommended = templates.find(t=>t.id===progress.recommendedTemplateId) ?? templates[0];
  return {...progress, templates, recommendedTemplateId:recommended?.id, activeSessionId:active?.id ?? null,
    activeName:active?.template_name_snapshot ?? null};
}

export function setStretch(db, body) {
  return recordStretch(db,instant(db),body);
}

function catalogRows(db, templateId) {
  return db.prepare(`SELECT te.*, e.name, e.tracking_mode, e.load_basis, e.unit, e.bar_weight, e.equipment_min, e.load_step
    FROM template_exercises te JOIN exercises e ON e.id=te.exercise_id WHERE te.template_id=? ORDER BY te.sort_order`).all(templateId);
}

function routineRows(db, templateId, rounds) {
  const rows = catalogRows(db,templateId);
  if (templateId==='hip-core') return hipCoreRows(templateId,rows,rows,rounds);
  if (templateId==='primer' || supportsExpress(templateId)) {
    const plan=hipCoreRows(templateId,rows,catalogRows(db,'hip-core'),rounds);
    return templateId==='primer' ? withShoulders(plan,rows[0],0)
      : withShoulders(plan,catalogRows(db,'primer')[0],2);
  }
  if (!rows.some(row=>row.exercise_id==='pt')) return rows;
  return prospectiveRoutine(rows, templateId, Object.fromEntries(
    db.prepare("SELECT * FROM exercises WHERE id IN ('wall','goblet')").all().map(e => [e.id,e])));
}

function snapshotSession(db, templateId, body) {
  const template = db.prepare('SELECT * FROM workout_templates WHERE id=? AND active=1 AND archived=0').get(templateId);
  if (!template) throw Object.assign(new Error('Unknown active template'), { status: 400 });
  if ((body.express !== undefined && typeof body.express !== 'boolean') ||
      (body.express && !supportsExpress(templateId))) {
    throw Object.assign(new Error('Invalid express workout'), {status:400});
  }
  if (body.rounds!==undefined && (templateId!=='hip-core' || ![1,2].includes(body.rounds))) {
    throw Object.assign(new Error('Invalid Hip & Core rounds'),{status:400});
  }
  if (body.includeShoulders!==undefined && (!body.express || typeof body.includeShoulders!=='boolean')) {
    throw Object.assign(new Error('Shoulder opt-in requires Express'),{status:400});
  }
  const full = routineRows(db, templateId, body.rounds);
  const rows = body.express ? expressRows(full,body.includeShoulders) : full;
  const name = body.express ? template.name+' · Express' : template.name;
  const sessionId = uid('session');
  const stamp = now();
  db.prepare(`INSERT INTO sessions(id,template_id,template_name_snapshot,performed_local_date,performed_at_utc,timezone,time_precision,actual_started_at,status,entry_source,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?, 'in_progress','live',?,?)`).run(sessionId, templateId, name, body.performedDate, stamp, body.timezone, 'datetime', stamp, stamp, stamp);
  for (const row of rows) {
    const sxId = uid('exercise');
    const suggested = row.exercise_id === 'bench' ? 145 : null;
    const prescription = {hipCore:row.hipCore,workSetCount:row.work_set_count,repMin:row.rep_min,repMax:row.rep_max,totalRepTarget:row.total_rep_target,durationMinSeconds:row.duration_min_seconds,durationMaxSeconds:row.duration_max_seconds,restSeconds:row.rest_seconds,barWeight:row.bar_weight,equipmentMin:row.equipment_min,loadStep:row.load_step,warmupEnabled:Boolean(row.warmup_enabled),optionalFinalRamp:Boolean(row.optional_final_ramp), optional:row.exercise_id==='pushups'};
    if(row.shoulder) prescription.shoulder=row.shoulder;
    db.prepare(`INSERT INTO session_exercises(id,session_id,exercise_id,prescribed_exercise_id,sort_order,name_snapshot,tracking_mode_snapshot,load_basis_snapshot,unit_snapshot,prescription_snapshot,suggestion_load,suggestion_reason,suggestion_policy_version,chosen_target_load,target_total_reps)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(sxId, sessionId, row.exercise_id, row.exercise_id, row.sort_order, row.name, row.tracking_mode, row.load_basis, row.unit, json(prescription), suggested, suggested ? 'Historical observation; confirm or override' : 'Choose a starting load', 'v1', suggested, row.total_rep_target);
    if (row.tracking_mode === 'sets' || row.exercise_id === 'wall') createSets(db, sxId, prescription, suggested);
  }
  return sessionId;
}

function createSets(db, sxId, p, load) {
  let order = 1;
  if (load != null && p.warmupEnabled && p.equipmentMin != null && p.loadStep != null) {
    for (const warmup of generateWarmups({chosenWorkLoad:load,equipmentMinimum:p.equipmentMin,step:p.loadStep,optionalFinalRamp:p.optionalFinalRamp})) {
      db.prepare(`INSERT INTO sets(id,session_exercise_id,sort_order,kind,target_load,target_rep_min,target_rep_max,status) VALUES (?,?,?,?,?,?,?,'pending')`)
        .run(uid('set'), sxId, order++, 'warmup', warmup.load, warmup.repMin, warmup.repMax);
    }
  }
  for (let i=1; i <= (p.workSetCount || 0); i++) {
    db.prepare(`INSERT INTO sets(id,session_exercise_id,sort_order,kind,prescribed_set_ordinal,target_load,target_rep_min,target_rep_max,status) VALUES (?,?,?,?,?,?,?,?,'pending')`)
      .run(uid('set'), sxId, order++, 'work', i, load, p.repMin, p.repMax);
  }
  if (p.durationMinSeconds != null) db.prepare('UPDATE sets SET target_duration_seconds=? WHERE session_exercise_id=?').run(p.durationMinSeconds,sxId);
}

function rebuildPendingSets(db, sxId, p, chosenWorkLoad) {
  const workStarted = db.prepare("SELECT 1 FROM sets WHERE session_exercise_id=? AND kind='work' AND status!='pending'").get(sxId);
  if (workStarted) return false;
  const resolvedWarmups = db.prepare("SELECT * FROM sets WHERE session_exercise_id=? AND kind='warmup' AND status!='pending' ORDER BY sort_order").all(sxId);
  const workSets = db.prepare("SELECT * FROM sets WHERE session_exercise_id=? AND kind='work' ORDER BY prescribed_set_ordinal").all(sxId);
  let ramps = [];
  if (chosenWorkLoad != null && p.warmupEnabled && p.equipmentMin != null && p.loadStep != null) {
    ramps = generateWarmups({
      chosenWorkLoad,
      equipmentMinimum:p.equipmentMin,
      step:p.loadStep,
      optionalFinalRamp:p.optionalFinalRamp,
      completedWarmups:resolvedWarmups
    }).filter((row) => !row.completed);
  }
  const resolvedLoads = new Set(resolvedWarmups.map((row) => row.actual_load ?? row.target_load));
  db.prepare('DELETE FROM sets WHERE session_exercise_id=?').run(sxId);
  let order = 1;
  const insertResolved = db.prepare(`INSERT INTO sets(id,session_exercise_id,sort_order,kind,prescribed_set_ordinal,target_load,target_rep_min,target_rep_max,actual_load,actual_reps,rir,note,status,performed_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const row of resolvedWarmups) insertResolved.run(row.id,sxId,order++,'warmup',null,row.target_load,row.target_rep_min,row.target_rep_max,row.actual_load,row.actual_reps,row.rir,row.note,row.status,row.performed_at);
  const insertWarmup = db.prepare(`INSERT INTO sets(id,session_exercise_id,sort_order,kind,target_load,target_rep_min,target_rep_max,status)
    VALUES (?,?,?,?,?,?,?,'pending')`);
  for (const ramp of ramps) {
    if (!resolvedLoads.has(ramp.load)) insertWarmup.run(uid('set'),sxId,order++,'warmup',ramp.load,ramp.repMin,ramp.repMax);
  }
  for (const row of workSets) insertResolved.run(row.id,sxId,order++,'work',row.prescribed_set_ordinal,row.status==='pending'?chosenWorkLoad:row.target_load,row.target_rep_min,row.target_rep_max,row.actual_load,row.actual_reps,row.rir,row.note,row.status,row.performed_at);
  return true;
}

export function createSession(db, body) {
  validateSessionCalendar(body.performedDate, body.timezone);
  finalizeExpiredSessions(db);
  return db.transaction(() => {
    const existing = db.prepare('SELECT response_json FROM mutation_requests WHERE request_id=?').get(body.requestId);
    if (existing) {
      const previous = JSON.parse(existing.response_json);
      if (!previous.id) throw Object.assign(new Error('Request already used'),{status:409});
      return replaySession(db, previous);
    }
    const active = db.prepare(`SELECT id FROM sessions WHERE status='in_progress'`).get();
    if (active) throw Object.assign(new Error('A workout is already active'), { status: 409, activeSessionId: active.id });
    const id = snapshotSession(db, body.templateId, body);
    const result = getSession(db, id);
    db.prepare('INSERT INTO mutation_requests(request_id,response_json,created_at) VALUES (?,?,?)').run(body.requestId, json(result), now());
    return result;
  })();
}

// Limit visits, not sets. A partially finished workout can still have real work.
function recentWork(db, session, exercise) {
  if (session.status !== 'in_progress' || exercise?.tracking_mode_snapshot !== 'sets' ||
      exercise.load_basis_snapshot === 'none' || !exercise.unit_snapshot) return [];
  const rows = db.prepare(`
    WITH work AS (
      SELECT s.id, s.performed_local_date AS date, s.performed_at_utc AS stamp,
        e.sort_order AS exercise_order, st.sort_order AS set_order,
        st.actual_load AS load, st.actual_reps AS reps
      FROM session_exercises e
      JOIN sessions s ON s.id=e.session_id
      JOIN sets st ON st.session_exercise_id=e.id
      WHERE e.exercise_id=? AND e.unit_snapshot=? AND e.load_basis_snapshot=?
        AND e.tracking_mode_snapshot='sets' AND e.record_kind='performed'
        AND st.kind='work' AND st.status='completed'
        AND s.status='completed'
        AND (s.performed_local_date < ? OR
          (s.performed_local_date = ? AND s.performed_at_utc < ?))
    ), recent AS (
      SELECT DISTINCT id, date, stamp FROM work ORDER BY date DESC, stamp DESC, id DESC LIMIT 5
    )
    SELECT work.* FROM recent JOIN work USING (id)
    ORDER BY work.date DESC, work.stamp DESC, work.id DESC, exercise_order, set_order
  `).all(exercise.exercise_id, exercise.unit_snapshot, exercise.load_basis_snapshot,
    session.performed_local_date, session.performed_local_date, session.performed_at_utc);
  const visits = new Map();
  for (const {id, date, stamp, load, reps} of rows) {
    if (!visits.has(id)) visits.set(id, {date, stamp, sets: []});
    visits.get(id).sets.push({load, reps});
  }
  return [...visits.values()];
}

export function getSession(db, id) {
  finalizeExpiredSessions(db);
  const session = db.prepare('SELECT * FROM sessions WHERE id=?').get(id);
  if (!session) return null;
  const exercises = db.prepare('SELECT * FROM session_exercises WHERE session_id=? ORDER BY sort_order').all(id).map((e) => ({
    ...e,
    prescription: JSON.parse(e.prescription_snapshot),
    ...(e.exercise_id==='shoulder-activation' ? {checked:db.prepare(
      'SELECT position FROM shoulder_checks WHERE session_exercise_id=? ORDER BY position'
    ).pluck().all(e.id)} : {}),
    sets: db.prepare(`SELECT w.*,q.equipment FROM sets w LEFT JOIN set_equipment q ON q.set_id=w.id
      WHERE w.session_exercise_id=? ORDER BY w.sort_order`).all(e.id).map(({equipment,...set})=>equipment?{...set,equipment}:set),
    pullupEntries: db.prepare('SELECT id,reps,created_at FROM pullup_entries WHERE session_exercise_id=? AND undone_at IS NULL ORDER BY rowid').all(e.id)
  }));
  const current = exercises.find(e => e.sort_order === session.active_exercise_order) ??
    exercises.find(e => e.status === 'pending');
  return {...session, exercises, recentWork: recentWork(db, session, current)};
}

// An overnight retry must not reopen an expired workout in the client.
function replaySession(db, recorded) {
  if (recorded.status !== 'in_progress') return recorded;
  const current = getSession(db, recorded.id);
  return current && current.status !== 'in_progress' ? current : recorded;
}

function mutate(db, sessionId, body, action, {allowCompleted=false, actionKey=null} = {}) {
  if (typeof body.requestId !== 'string' || !body.requestId.trim() || !Number.isSafeInteger(body.revision) || body.revision < 0) {
    throw Object.assign(new Error('requestId and a nonnegative integer revision are required'), {status:400});
  }
  // Commit expiration before checking a stale writer so a 409 cannot roll it back.
  finalizeExpiredSessions(db);
  const fingerprint = actionKey ? createHash('sha256').update(json({sessionId,actionKey,body:Object.fromEntries(Object.entries(body).sort(([a],[b])=>a.localeCompare(b)))})).digest('hex') : null;
  return db.transaction(() => {
    const prior = db.prepare(`SELECT m.*,e.request_fingerprint FROM mutation_requests m
      LEFT JOIN exit_mutation_requests e USING(request_id) WHERE m.request_id=?`).get(body.requestId);
    if (prior) {
      const result = JSON.parse(prior.response_json);
      if (result.id !== sessionId || (fingerprint && prior.request_fingerprint !== fingerprint)) {
        throw Object.assign(new Error('requestId already used for another mutation'), {status:409});
      }
      return replaySession(db, result);
    }
    const session = db.prepare('SELECT * FROM sessions WHERE id=?').get(sessionId);
    if (!session) throw Object.assign(new Error('Session not found'), {status:404});
    if (session.revision !== body.revision) throw Object.assign(new Error('Session changed elsewhere'), {status:409,current:getSession(db,sessionId)});
    if (session.status !== 'in_progress' && !(allowCompleted && session.status === 'completed')) {
      throw Object.assign(new Error('Workout is no longer in progress'), {status:409,current:getSession(db,sessionId)});
    }
    action(session);
    db.prepare('UPDATE sessions SET revision=revision+1, updated_at=? WHERE id=?').run(now(), sessionId);
    const result = getSession(db, sessionId);
    db.prepare('INSERT INTO mutation_requests(request_id,response_json,created_at) VALUES (?,?,?)').run(body.requestId, json(result), now());
    if (fingerprint) db.prepare('INSERT INTO exit_mutation_requests VALUES (?,?)').run(body.requestId, fingerprint);
    return result;
  })();
}

function restDeadline(seconds) { return seconds == null ? null : new Date(Date.now() + seconds*1000).toISOString(); }
function requireNumber(value, name, {integer=false,min=0}={}) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || (integer && !Number.isInteger(value))) throw Object.assign(new Error(`${name} is invalid`), {status:400});
}

export function setTarget(db, sessionId, sxId, body) {
  requireNumber(body.chosenTargetLoad, 'chosenTargetLoad');
  return mutate(db,sessionId,body,() => {
    const sx=db.prepare('SELECT * FROM session_exercises WHERE id=? AND session_id=?').get(sxId,sessionId); if(!sx) throw Object.assign(new Error('Exercise not found'),{status:404});
    if(sx.tracking_mode_snapshot!=='sets') throw Object.assign(new Error('Load targets require a set exercise'),{status:400});
    if(sx.exercise_id==='shoulder-activation' || JSON.parse(sx.prescription_snapshot).hipCore) throw Object.assign(new Error('No numeric load for this exercise'),{status:400});
    const p=JSON.parse(sx.prescription_snapshot);
    db.prepare('UPDATE session_exercises SET chosen_target_load=? WHERE id=?').run(body.chosenTargetLoad,sxId);
    db.prepare("UPDATE sets SET target_load=? WHERE session_exercise_id=? AND kind='work' AND status='pending'").run(body.chosenTargetLoad,sxId);
    const rebuilt = rebuildPendingSets(db,sxId,p,body.chosenTargetLoad);
    if (rebuilt && body.skipWarmups === true) {
      db.prepare("UPDATE sets SET status='skipped' WHERE session_exercise_id=? AND kind='warmup' AND status='pending'").run(sxId);
    }
  });
}

export function logWarmup(db, sessionId, sxId, body) {
  requireNumber(body.actualLoad, 'actualLoad');
  requireNumber(body.actualReps, 'actualReps', {integer:true});
  return mutate(db, sessionId, body, session => {
    const exercise = db.prepare('SELECT * FROM session_exercises WHERE id=? AND session_id=?').get(sxId,sessionId);
    if (!exercise || exercise.status !== 'pending' || exercise.sort_order !== session.active_exercise_order) {
      throw Object.assign(new Error('Exercise is not active'), {status:409});
    }
    if (exercise.tracking_mode_snapshot !== 'sets' || exercise.load_basis_snapshot !== 'external_total' || exercise.exercise_id === 'goblet') {
      throw Object.assign(new Error('Warm-ups do not apply to this exercise'), {status:400});
    }
    const sets = db.prepare('SELECT * FROM sets WHERE session_exercise_id=? ORDER BY sort_order DESC').all(sxId);
    const work = sets.filter(s => s.kind === 'work');
    if (!work.length || work.some(s => s.status !== 'pending') || sets.some(s => s.kind === 'warmup' && s.status === 'pending')) {
      throw Object.assign(new Error('Manual warm-ups require an unstarted work set and no pending warm-ups'), {status:409});
    }
    // Shift from the end to keep sort_order unique and preserve every work set ID.
    const shift = db.prepare('UPDATE sets SET sort_order=sort_order+1 WHERE id=?');
    for (const row of work) shift.run(row.id);
    db.prepare(`INSERT INTO sets(id,session_exercise_id,sort_order,kind,actual_load,actual_reps,status,performed_at)
      VALUES (?,?,?,'warmup',?,?,'completed',?)`).run(uid('set'),sxId,work.at(-1).sort_order,body.actualLoad,body.actualReps,now());
    const {restSeconds} = JSON.parse(exercise.prescription_snapshot);
    db.prepare('UPDATE sessions SET rest_ends_at=? WHERE id=?').run(restDeadline(restSeconds),sessionId);
  });
}

export function updateWarmupSettings(db, sessionId, sxId, body) {
  requireNumber(body.barWeight,'barWeight');
  requireNumber(body.equipmentMinimum,'equipmentMinimum');
  requireNumber(body.loadStep,'loadStep',{min:Number.EPSILON});
  if (body.equipmentMinimum < body.barWeight) throw Object.assign(new Error('equipmentMinimum must include at least the bar weight'),{status:400});
  if (typeof body.warmupEnabled !== 'boolean' || typeof body.optionalFinalRamp !== 'boolean') throw Object.assign(new Error('Warm-up choices are invalid'),{status:400});
  return mutate(db,sessionId,body,(session) => {
    if (session.status !== 'in_progress') throw Object.assign(new Error('Warm-up settings can only be changed during an active workout'),{status:409});
    const sx=db.prepare('SELECT * FROM session_exercises WHERE id=? AND session_id=?').get(sxId,sessionId);
    if(!sx) throw Object.assign(new Error('Exercise not found'),{status:404});
    if(sx.tracking_mode_snapshot!=='sets' || sx.load_basis_snapshot!=='external_total') throw Object.assign(new Error('Warm-up equipment settings do not apply to this exercise'),{status:400});
    const p=JSON.parse(sx.prescription_snapshot);
    Object.assign(p,{barWeight:body.barWeight,equipmentMin:body.equipmentMinimum,loadStep:body.loadStep,warmupEnabled:body.warmupEnabled,optionalFinalRamp:body.optionalFinalRamp});
    db.prepare('UPDATE session_exercises SET prescription_snapshot=? WHERE id=?').run(json(p),sxId);
    db.prepare(`UPDATE exercises SET bar_weight=?,equipment_min=?,load_step=?,warmup_default=?,optional_final_ramp=? WHERE id=?`)
      .run(body.barWeight,body.equipmentMinimum,body.loadStep,Number(body.warmupEnabled),Number(body.optionalFinalRamp),sx.exercise_id);
    db.prepare(`UPDATE template_exercises SET warmup_enabled=?,optional_final_ramp=? WHERE exercise_id=?`)
      .run(Number(body.warmupEnabled),Number(body.optionalFinalRamp),sx.exercise_id);
    rebuildPendingSets(db,sxId,p,sx.chosen_target_load);
  });
}

// The live runner advances in the same transaction as the final set. Older
// clients and callers recording sets out of order still resolve explicitly.
function recordSet(db, sessionId, setId, body, action) {
  return mutate(db,sessionId,body,session=>{
    const row=db.prepare(`SELECT s.*,e.prescription_snapshot,e.tracking_mode_snapshot,e.sort_order AS exercise_order
      FROM sets s JOIN session_exercises e ON e.id=s.session_exercise_id
      WHERE s.id=? AND e.session_id=? AND e.status='pending'`).get(setId,sessionId);
    if(!row) throw Object.assign(new Error('Set not found'),{status:404});
    if(row.status!=='pending') throw Object.assign(new Error('Set is already resolved'),{status:409});
    const advance=body.advanceOnLastSet===true;
    if(advance && row.exercise_order!==session.active_exercise_order) {
      throw Object.assign(new Error('Exercise is not active'),{status:409});
    }

    if(action==='skip') {
      db.prepare("UPDATE sets SET status='skipped' WHERE id=?").run(setId);
    } else {
      if(action==='hold') {
        if(row.tracking_mode_snapshot!=='duration'||row.target_duration_seconds==null) throw Object.assign(new Error('Hold not found'),{status:404});
        db.prepare("UPDATE sets SET actual_duration_seconds=?,status='completed',performed_at=? WHERE id=?")
          .run(body.actualDurationSeconds,now(),setId);
      } else {
        if(row.target_duration_seconds!=null) throw Object.assign(new Error('Use hold logging for timed holds'),{status:400});
        recordEquipment(db,setId,row,body);
        db.prepare("UPDATE sets SET actual_load=?,actual_reps=?,rir=?,status='completed',performed_at=? WHERE id=?")
          .run(body.actualLoad,body.actualReps,body.rir??null,now(),setId);
      }
      const {restSeconds}=JSON.parse(row.prescription_snapshot);
      db.prepare('UPDATE sessions SET rest_ends_at=? WHERE id=?').run(restDeadline(restSeconds),sessionId);
    }

    if(!advance) return;
    const {session_exercise_id:exerciseId}=row;
    const remaining=db.prepare("SELECT 1 FROM sets WHERE session_exercise_id=? AND status='pending'").get(exerciseId);
    if(remaining) return;
    const performed=db.prepare("SELECT 1 FROM sets WHERE session_exercise_id=? AND status='completed'").get(exerciseId);
    db.prepare('UPDATE session_exercises SET status=? WHERE id=?').run(performed?'completed':'skipped',exerciseId);
    // Keep the deadline from the lift just performed while the next one loads.
    db.prepare('UPDATE sessions SET active_exercise_order=active_exercise_order+1 WHERE id=?').run(sessionId);
  });
}

export function logHold(db, sessionId, setId, body) {
  requireNumber(body.actualDurationSeconds,'actualDurationSeconds',{integer:true});
  return recordSet(db,sessionId,setId,body,'hold');
}

export function logSet(db, sessionId, setId, body) {
  requireNumber(body.actualLoad,'actualLoad');
  requireNumber(body.actualReps,'actualReps',{integer:true});
  if(body.rir!=null) requireNumber(body.rir,'rir',{integer:true});
  return recordSet(db,sessionId,setId,body,'log');
}

export function skipSet(db,sessionId,setId,body) {
  return recordSet(db,sessionId,setId,body,'skip');
}

export function addReps(db,sessionId,sxId,body){requireNumber(body.reps,'reps',{integer:true,min:1});return mutate(db,sessionId,body,()=>{const sx=db.prepare("SELECT * FROM session_exercises WHERE id=? AND session_id=? AND tracking_mode_snapshot='total_reps'").get(sxId,sessionId);if(!sx)throw Object.assign(new Error('Pull-up exercise not found'),{status:404});db.prepare('INSERT INTO pullup_entries VALUES (?,?,?,?,NULL)').run(uid('entry'),sxId,body.reps,now());db.prepare('UPDATE session_exercises SET actual_total_reps=COALESCE(actual_total_reps,0)+? WHERE id=?').run(body.reps,sxId);const p=JSON.parse(sx.prescription_snapshot);db.prepare('UPDATE sessions SET rest_ends_at=? WHERE id=?').run(restDeadline(p.restSeconds),sessionId)})}
export function undoReps(db,sessionId,sxId,body){return mutate(db,sessionId,body,()=>{const last=db.prepare('SELECT * FROM pullup_entries WHERE session_exercise_id=? AND undone_at IS NULL ORDER BY rowid DESC LIMIT 1').get(sxId);if(!last)throw Object.assign(new Error('Nothing to undo'),{status:400});db.prepare('UPDATE pullup_entries SET undone_at=? WHERE id=?').run(now(),last.id);db.prepare('UPDATE session_exercises SET actual_total_reps=MAX(0,COALESCE(actual_total_reps,0)-?) WHERE id=?').run(last.reps,sxId)})}
export function correctTotal(db,sessionId,sxId,body){requireNumber(body.actualTotalReps,'actualTotalReps',{integer:true});requireNumber(body.actualAddedLoad,'actualAddedLoad');return mutate(db,sessionId,body,()=>{db.prepare('UPDATE session_exercises SET actual_total_reps=?,actual_added_load=? WHERE id=? AND session_id=?').run(body.actualTotalReps,body.actualAddedLoad,sxId,sessionId)})}
export function checkShoulder(db,sessionId,sxId,body) {
  const {position,done}=body;
  requireNumber(position,'position',{integer:true,min:1});
  return mutate(db,sessionId,body,session=>{
    const row=db.prepare(`SELECT prescription_snapshot FROM session_exercises
      WHERE id=? AND session_id=? AND exercise_id='shoulder-activation' AND sort_order=? AND status='pending'`)
      .get(sxId,sessionId,session.active_exercise_order);
    if(!row) throw Object.assign(new Error('Shoulder block is not active'),{status:409});
    if(typeof done!=='boolean' || position>JSON.parse(row.prescription_snapshot).shoulder.length)
      throw Object.assign(new Error('Invalid shoulder check'),{status:400});
    if(done) db.prepare('INSERT OR IGNORE INTO shoulder_checks VALUES (?,?,?)').run(sxId,position,now());
    else db.prepare('DELETE FROM shoulder_checks WHERE session_exercise_id=? AND position=?').run(sxId,position);
  },{actionKey:'shoulder-'+sxId});
}

export function resolveExercise(db,sessionId,sxId,body,status) {
  return mutate(db,sessionId,body,session=>{
    const sx=db.prepare('SELECT * FROM session_exercises WHERE id=? AND session_id=?').get(sxId,sessionId);
    if(!sx) throw Object.assign(new Error('Exercise not found'),{status:404});
    if(sx.exercise_id==='shoulder-activation') {
      if(sx.sort_order!==session.active_exercise_order || sx.status!=='pending')
        throw Object.assign(new Error('Shoulder block is not active'),{status:409});
      if(body.actualDurationSeconds!=null) throw Object.assign(new Error('Use the checklist'),{status:400});
      const count=db.prepare('SELECT COUNT(*) FROM shoulder_checks WHERE session_exercise_id=?').pluck().get(sxId);
      status=count===JSON.parse(sx.prescription_snapshot).shoulder.length?'completed':'skipped';
    }
    if(['wall','goblet'].includes(sx.exercise_id)) {
      if(body.actualDurationSeconds!=null) throw Object.assign(new Error('Log each hold separately'),{status:400});
      if(status==='completed' && !db.prepare("SELECT 1 FROM sets WHERE session_exercise_id=? AND status='completed'").get(sxId)) status='skipped';
    }
    if(body.actualDurationSeconds!=null) requireNumber(body.actualDurationSeconds,'actualDurationSeconds',{integer:true});
    db.prepare('UPDATE session_exercises SET status=?,actual_duration_seconds=? WHERE id=?').run(status,body.actualDurationSeconds??null,sxId);
    db.prepare("UPDATE sets SET status='skipped' WHERE session_exercise_id=? AND status='pending'").run(sxId);
    db.prepare('UPDATE sessions SET active_exercise_order=active_exercise_order+1,rest_ends_at=NULL WHERE id=?').run(sessionId);
  });
}
export function completeSession(db, sessionId, body) {
  return mutate(db, sessionId, body, () => finalizeSession(db, sessionId, instant(db).toISOString()), {actionKey:'complete'});
}

export function cancelSession(db, sessionId, body) {
  return mutate(db, sessionId, body, () => {
    db.prepare("UPDATE sessions SET status='abandoned',actual_ended_at=?,rest_ends_at=NULL WHERE id=?")
      .run(instant(db).toISOString(), sessionId);
  }, {actionKey:'cancel'});
}

export function saveSessionForLater(db, sessionId, body) {
  return mutate(db, sessionId, body, session => {
    validateSessionCalendar(session.performed_local_date, session.timezone);
    db.prepare('UPDATE sessions SET saved_for_later_at=? WHERE id=?').run(instant(db).toISOString(), sessionId);
  }, {actionKey:'save-for-later'});
}

export function resumeSession(db, sessionId, body) {
  return mutate(db, sessionId, body, () => {}, {actionKey:'resume'});
}

export function correctSet(db,sessionId,setId,body) {
  requireNumber(body.actualLoad,'actualLoad');
  requireNumber(body.actualReps,'actualReps',{integer:true});
  return mutate(db,sessionId,body,()=>{
    const row=db.prepare(`SELECT e.prescription_snapshot FROM sets w JOIN session_exercises e
      ON w.session_exercise_id=e.id WHERE w.id=? AND e.session_id=? AND w.status='completed'
      AND w.target_duration_seconds IS NULL`).get(setId,sessionId);
    if(!row) throw Object.assign(new Error('Completed set not found'),{status:404});
    recordEquipment(db,setId,row,body);
    db.prepare('UPDATE sets SET actual_load=?,actual_reps=?,rir=? WHERE id=?')
      .run(body.actualLoad,body.actualReps,body.rir??null,setId);
  }, {allowCompleted:true});
}

function recordEquipment(db,setId,row,body) {
  const {hipCore}=JSON.parse(row.prescription_snapshot);
  if(hipCore && body.actualLoad!==0) throw Object.assign(new Error('Hip & Core uses zero numeric load'),{status:400});
  if(body.equipment!==undefined) {
    if(!hipCore?.equipment?.includes(body.equipment)) throw Object.assign(new Error('Invalid equipment'),{status:400});
    db.prepare('INSERT INTO set_equipment(set_id,equipment) VALUES (?,?) ON CONFLICT(set_id) DO UPDATE SET equipment=excluded.equipment').run(setId,body.equipment);
  }
}
