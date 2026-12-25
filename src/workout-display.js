import {generateWarmups} from '../shared/warmups.js';

export function previewWorkWeight(exercise, draft) {
  const load = Number(draft);
  const {sets, prescription} = exercise;
  if (draft === '' || !Number.isFinite(load) || load < 0 || load === exercise.chosen_target_load ||
      !prescription.warmupEnabled || sets.some(s => s.kind === 'work' && s.status !== 'pending')) return null;

  // Match the saved ramp, including skipped warm-ups in the resolved history.
  const resolved = sets.filter(s => s.kind === 'warmup' && s.status !== 'pending');
  const pending = generateWarmups({
    chosenWorkLoad: load,
    equipmentMinimum: prescription.equipmentMin,
    step: prescription.loadStep,
    optionalFinalRamp: prescription.optionalFinalRamp,
    completedWarmups: resolved
  }).filter(row => !row.completed).map(row => ({
    id: `preview-${row.load}`, kind: 'warmup', status: 'pending',
    target_load: row.load, target_rep_min: row.repMin, target_rep_max: row.repMax
  }));
  const work = sets.filter(s => s.kind === 'work').map(s => ({...s, target_load: load}));
  return [...resolved, ...pending, ...work];
}

export function restDisplay(deadline, now) {
  const seconds = Math.ceil((Date.parse(deadline) - now) / 1000);
  const elapsed = Math.abs(seconds);
  const minutes = Math.floor(elapsed / 60);
  const time = `${seconds < 0 ? '−' : ''}${minutes}:${String(elapsed % 60).padStart(2, '0')}`;
  const label = seconds < 0 ? 'Past rest target' : seconds === 0 ? 'Rest target reached' : 'Rest remaining';
  return {time, label};
}

export function loadCue(exercise, weight) {
  const {unit_snapshot: unit, load_basis_snapshot: basis, prescription} = exercise;
  if (basis === 'none') return ['Bodyweight'];
  if (weight === '' || weight == null || Number(weight) < 0) return ['Enter weight'];
  const previous = exercise.sets.findLast(set => set.status === 'completed');
  const barbell = basis === 'external_total' && prescription.barWeight != null;
  if (previous?.actual_load == null) {
    if (barbell && Number(weight) === prescription.barWeight) return ['Start with the bar', `${weight} ${unit} barbell`];
    return [basis === 'per_hand' ? 'Per hand' : basis === 'added_bodyweight' ? 'Added weight' : 'Total weight'];
  }
  const change = Number((Number(weight) - previous.actual_load).toFixed(6));
  if (!change) return ['Same weight'];
  const sign = change > 0 ? '+' : '−';
  const total = `${sign}${Math.abs(change)} ${unit} ${basis === 'per_hand' ? 'per hand' : 'total'}`;
  return barbell ? [`${sign}${Math.abs(change) / 2} ${unit} per side`, total] : [total];
}

export function lastEntry(exercises) {
  for (const exercise of exercises.toReversed()) {
    const batch = exercise.pullupEntries.at(-1);
    if (batch) return `${batch.reps} ${exercise.name_snapshot.toLowerCase()}`;
    const set = exercise.sets.findLast(s => s.status === 'completed');
    if (!set) continue;
    if (set.actual_duration_seconds != null) return `${set.actual_duration_seconds} sec`;
    if (exercise.load_basis_snapshot === 'none') return `${set.actual_reps} ${exercise.prescription?.hipCore?.unit ?? 'reps'}`;
    return `${set.actual_load} ${exercise.unit_snapshot} × ${set.actual_reps}`;
  }
  return null;
}
