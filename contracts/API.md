# JAK-6 API contract

All mutation requests carry a unique `requestId`. Reusing it returns the original successful response and never repeats the mutation. Session mutations also carry the caller's current `revision`; a stale revision returns HTTP 409 with the current session.

- `GET /api/today?timezone=America%2FLos_Angeles` — supply the device IANA zone. Defaults to America/Los_Angeles for older clients. Returns local `date`, Monday `weekStart`, `ptDays`, `strengthCount`, checked `stretches` slots, active session ID/name, recommended template ID and templates with ordered `full` and `express` previews. Standalone PT has no Express option.
- `PUT /api/quad-stretches` — `{requestId, day, timezone, slot, done}` sets or clears one local-day slot (integer 1–3, boolean done). Only today is editable. Retries replay the receipt without changing later edits. A different payload under the same ID or a date rollover returns 409.
- `POST /api/sessions` — `{requestId, templateId, performedDate, timezone, express?}`; creates one active session and snapshots its ordered prescription. Set `express:true` only for `flex-a`, `flex-b` or `flex-c`. Old A/C clients retain their original template IDs.
- `GET /api/sessions/:id` — complete session, exercise snapshots, sets, pull-up undo state, rest deadline, and recent work for the active lift.
- `PATCH /api/sessions/:id/exercises/:exerciseId/target` — `{requestId, revision, chosenTargetLoad}`; changes pending targets and eligible pending warm-ups.
- `PATCH /api/sessions/:id/exercises/:exerciseId/warmup-settings` — `{requestId, revision, barWeight, equipmentMinimum, loadStep, warmupEnabled, optionalFinalRamp}`; persists external-total equipment defaults for future sessions, updates the active session snapshot, and recalculates only eligible pending warm-ups.
- `POST /api/sessions/:id/sets/:setId/log` — `{requestId, revision, actualLoad, actualReps, rir?}`; confirms exactly one set and advances focus.
- `POST /api/sessions/:id/sets/:setId/hold` — `{requestId, revision, actualDurationSeconds, advanceOnLastSet?}` logs one wall hold.
- `POST /api/sessions/:id/sets/:setId/skip` — `{requestId, revision}`.
- `POST /api/sessions/:id/exercises/:exerciseId/reps` — `{requestId, revision, reps}`; appends a recoverable pull-up or chin-up batch and updates the authoritative total.
- `POST /api/sessions/:id/exercises/:exerciseId/reps/undo` — `{requestId, revision}`; removes only the last active-session batch.
- `PATCH /api/sessions/:id/exercises/:exerciseId/total` — `{requestId, revision, actualTotalReps, actualAddedLoad}`.
- `POST /api/sessions/:id/exercises/:exerciseId/complete` — `{requestId, revision, actualDurationSeconds?}`.
- `POST /api/sessions/:id/exercises/:exerciseId/skip` — `{requestId, revision}`.
- `POST /api/sessions/:id/complete` — `{requestId, revision}`.
- `PATCH /api/sets/:setId` — `{requestId, sessionId, revision, actualLoad, actualReps, rir?}`; corrects a confirmed set.

Null means unknown. Zero reps is a confirmed attempt. Set-based actuals exist only after log confirmation. Every successful logging mutation stores a rest deadline where applicable; reads never reset it.

Session responses include `recentWork`, a newest-first array of up to five earlier submitted sessions for the active weighted set exercise. Each entry has a local `date`, nullable UTC `stamp` and ordered `sets` of `{load, reps}` from confirmed work sets. History matches the exercise ID, unit and load basis across templates. Same-day visits need a known earlier time. An empty array means no applicable history.

Warm-up equipment values are total loads in the exercise unit. `equipmentMinimum` must include at least `barWeight`, and `loadStep` must be positive. Changing settings after a work set has resolved does not insert or replace warm-up rows. Canonical exercise-name corrections affect future sessions; existing `name_snapshot` values remain historical records.
