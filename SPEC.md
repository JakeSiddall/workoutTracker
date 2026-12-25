# Workout Tracker — consolidated specification

The flexible strength plan supersedes the original A/C rotation for new workouts. The milestones below also describe longer-term functionality.

## 1. Purpose and scope

Open the app, select or accept the recommended strength workout, follow exercises and warm-ups, record actual performance, and retain detailed history that ChatGPT can query.

Keep it simple. Single user, one active plan, four screens: Today, Workout, History, Settings. Strava handles running and cycling. Cardio stays outside the strength rotation. The app does not infer recovery from activity or medical records.

Required: strength logging; weight suggestions and overrides; warm-ups; rest timer; total-reps pull-ups; timed/PT completion; last-performed displays; past-workout entry and corrections; editable templates; recovery from phone/network interruptions; read-only detailed ChatGPT access.

Deferred: HealthKit companion, automatic Strava import, coaching chatbot, automatic medical/recovery decisions, home-screen charts, weight projections, multiple users, elaborate periodization, plate-inventory optimization, one-off live workout builder, reminder system, recommendation approval queue.

## 2. Screens and interaction

### Today

- Show Resume if a session is in progress. Only one active session at a time for this single-user prototype.
- Offer Strength A, Strength B, optional Strength C, standalone Knee PT, Hip & Core and Primer. Show the actual exercise targets for the selected Full or Express workout before starting. All workouts are location-independent.
- Begin with A and alternate A/B across week boundaries, even after time away. After both have been logged this local Monday–Sunday week, suggest optional C once. After C, continue opposite the last primary lift. The user may always choose any workout. There is no missed-workout backlog.
- Use the most recent completed strength session by performed local date and time. Count partial and Express submissions with at least one positive work rep outside PT and Hip & Core or actual rep total. Exclude warm-ups, load-only entries, abandoned and empty visits, standalone PT, stretches and PT-only work inside strength sessions. Legacy A counts as A and legacy C counts as B for recommendations only.
- Show weekly strength sessions and PT days with a three-day PT goal. Count one day for three positive wall holds and three positive goblet work sets logged on that date across submitted sessions. This measures participation, so a short hold or a rep shortfall counts. Skipped, zero and missing actuals do not. Keep all original values for review.
- Track the chair quadriceps stretch separately on Today. Each of three daily checkboxes confirms two 30-second holds. Allow undo and retain prior days. Use the device timezone for the current day and week, and each session’s recorded local date for its workout day.

- Show the last strength session and the selected template's last performed date, e.g. “Strength C · last completed 9 days ago.” No historical record means “Not logged yet,” not “Never performed.”
- Provide Start and Log past workout. Historical sessions sort by when performed, not when entered.

### Workout

- Preview the ordered exercises; show previous actual performance and days since the exact exercise was last performed across all templates/plans.
- During weighted sets, show “Last time” with the previous work weight or range and elapsed days directly under the exercise name. Below Workout order, chart the heaviest weight lifted for at least one rep per session against calendar date. Use up to five previous submitted sessions with the same exercise, unit and load basis. Include partial submissions and exclude cancelled sessions. Show the chart when there are at least two distinct dates with weights. History never changes today's targets.
- Emphasize elapsed time beside the previous weight. Label every plotted date at its actual position on the calendar scale. Stagger labels vertically when dates are close together and show at least five evenly spaced weight labels.
- One prominent set at a time within the current exercise, with editable work weight, target rep range, expandable warm-up/work-set overview, and a rest timer. This focused-set layout is approved. Expand history, notes, and optional RIR only when needed.
- A suggestion pre-fills the chosen work weight. Editing it changes pending work-set target weights and regenerates pending warm-ups. Completed records remain unchanged.
- For a normal set, show target weight and rep range. One “Log set” action can confirm those values as actual; prefilled actual inputs alone are not evidence of a performed set. Default rep input is the range's lower bound. Jake may edit actual reps/load before or after confirmation.
- A shortfall is still a completed set with actual reps; missed target is a derived outcome. Allow explicit skipped sets and zero-rep attempts. Null actual values mean unrecorded, not zero.
- Store original exercise-level suggestion and prescription snapshot plus chosen target; no need to retain every intermediate keystroke or target revision.
- Add one extra set or skip a set with simple controls. Substitution selects an exercise from the catalog and is session-only; retain the original prescribed exercise reference. A different exercise starts its own history and does not inherit load recommendations blindly.
- Pull-ups use a target total and actual total, optional added weight, and no required set count. Enter “Reps just completed” in a blank numeric-entry field, then “Add reps” adds that batch to the running total and clears the field. Support undo of the last entry and direct total correction. “Finish pull-ups” is available at any total, including below target; reaching the target does not auto-finish or truncate an entry. Keep the actual total as the authoritative historical result; the in-progress entry/undo buffer is UI state, not a new programming model. Default added weight is explicitly bodyweight/0 lb. Changing load partway through is recorded in notes in v1; do not invent a uniform load for an unknown mixed-load total.
- Log wall holds individually in seconds. Log goblet work sets individually with a user-chosen kettlebell weight and actual reps. Skip remains available. Preserve the duration-only control for legacy sessions. No automatic PT weight increases.
- Chin-ups have the same total-reps controls as pull-ups, with their own exercise ID, targets and history.
- During a live workout, “Log set” records actual performance and advances directly to the next pending set or exercise. The final log of an exercise and the advance commit together. “Finish workout” remains explicit. A rejected log keeps entered values and any running countdown in place.
- While resting, Jake can lower the chosen weight for all remaining work sets. Keep completed actuals and targets unchanged, and do not insert new warm-ups after work has begun. Editing only a set's actual weight does not silently change future targets.
- At midnight in the workout’s stored timezone, automatically submit any unfinished workout, including one left open without saving. Preserve all logged sets and entries, skip pending work, clear the rest timer and keep the original workout date. Leave the actual end time unknown. Catch up after downtime before serving or modifying workout data.
- Finish shows what was actually logged, including skipped/unknown items. No per-exercise accept/reject recommendation workflow.

#### Option A · One-screen rest and logging

- Return to the top after a successful log. Show the last actuals, a large countdown on white, the upcoming lift and set number, rep range, editable weight and reps, and a single primary “Log set” button. Hide secondary controls in disclosures below the button.
- Use the exercise's configured rest period. Pull-up “Add reps” starts the same countdown. Calculate from the saved deadline on every tick and on return to the page. At zero show “Rest target reached”, then “Past rest target” with negative elapsed time. Logging works at any time. Omit the clock when there is no deadline.
- Compare the current input with the last actual weight from this exercise. For example, after 70 lb on a barbell, 100 lb shows “+15 lb per side” and “+30 lb total”. Show “Same weight” when equal. Respect the load basis and omit comparisons across exercises or unknown loads.
- If warm-ups are enabled and a work target is missing, show work-weight setup before the first work set. Preview the ramp and allow starting warm-ups or going straight to work sets. Keep Warm-up settings at the same level as Work weight. On later untargeted work sets, prefill the last actual work weight for confirmation. Bodyweight push-ups require only reps. Timed holds require seconds.

Acceptance walkthrough on iPhone Safari

1. Log an edited warm-up weight. Check the next target, load change and timer without scrolling. Log early and verify a double tap records one set.
2. Open set history, change the remaining work weight, and check the updated targets and unchanged deadline.
3. Switch apps or lock and unlock the phone. Verify the clock crosses zero and logging stays available.
4. Check equal weights, an exercise transition, pull-ups, holds, a rejected log, and the final workout confirmation.

### History

- List sessions by performed date with details and edit/correct actions. Session corrections must recalculate future suggestions, not rewrite snapshots of subsequent completed workouts.
- Log past workout: pick a date, optionally a time, and an active or archived template, or a blank manual session. Reuse the same exercise and set components without timers.
- Prefill planned fields only. Do not fill actual values unless Jake confirms them. Unknown warm-ups, weights, reps, duration, or RIR stay unknown; a template is not proof the prescribed work occurred.
- Date-only records have `time_precision=date`; do not invent start/end times or duration. Within a date, use explicit times when known, otherwise a stable UI order; do not use ambiguous same-day order to award an increase.
- Allow corrections and deleting an erroneous workout with confirmation. Editing a template never alters a completed session. Archive templates/exercises referenced by history instead of deleting their identity.

### Settings

- Current plan: rename/add/archive templates; select active plan; order templates/exercises; edit exercise, set count, rep range or total target, duration, rest, and load increment. This same small editor is sufficient for replacing the program later.
- Catalog exercises have stable IDs. Rename preserves identity; changing to a meaningfully different variation uses a different ID.
- Per exercise, configure equipment minimum, practical load step, warm-up on/off, and optional final ramp. No stock tracking for individual plates in v1.
- Units default to lb. Each historical load records its unit and basis. No automatic unit conversion or merging differently configured exercises in v1.
- Provide data export (JSON) and backup instructions. Recovery is part of the product, not a later analytics feature.

## 3. Flexible strength plan and historical facts

Aim for two strength sessions a week, with a third when time allows. Both primary workouts use the same equipment at home and at the gym. Keep full sessions under an hour. Each strength session begins with the two PT movements in the order below. Standalone Knee PT includes only those movements.

| Workout | Exercise in order | Target | Rest |
|---|---|---|---|
| Strength and PT | Wall squat | 3 holds of 60 seconds or longer | Self-paced |
| Strength and PT | Goblet squat | 3 × 8–12 | Self-paced |
| Full A/B/C and opted-in Express | Shoulder Activation | 1 round of 7 drills | Self-paced |
| A | Bench press | 3 × 5–6 | 165 sec |
| A | Romanian deadlift | 3 × 6–8 | 165 sec |
| A | Pull-ups | Total reps | 90 sec |
| A | Calf raise | 2 × 10–15 | 90 sec |
| B | Trap-bar squat | 3 × 5–6 | 165 sec |
| B | Overhead press | 3 × 5–6 | 150 sec |
| B | Barbell row | 3 × 6–8 | 120 sec |
| B | Push-ups, optional | 2 × 8–15 | 90 sec |
| C | Close-grip bench press | 3 × 6–10 | 150 sec |
| C | Chin-ups | Total reps | 90 sec |
| C | Calf raise | 2 × 12–15 | 90 sec |
| C | Hanging knee raises | 2 × 8–15 | 60 sec |

Express keeps the full PT block, warm-ups, and total-rep movements. It limits the main lifts to two work sets and omits calf raises, push-ups and the entire Hip & Core finisher including hanging knee raises. Store the Express label and actual shortened prescription in the new session snapshot. No skipped accessory records are created for omitted exercises.

### Shoulder Activation

Include the five-minute checklist after goblet squats and before the first lift on Full A, B and C. Keep all lift-specific warm-up sets. Express starts with shoulders off and offers an opt-in with an updated preview.

Use one round of 5–8 easy reps per drill with a two-second pause and controlled return. Show setup instructions for both door belts and crossed cord pairs. The yellow pair is 10 lb and the purple pair is 7 lb. These are equipment labels. Never log them as loads.

| Door belt | Movement | Cords |
|---|---|---|
| Eye | Crossover row | Yellow |
| Eye | Reverse fly | Purple |
| Eye | Lat pulldown | Yellow |
| Knee | 90/90 external rotation | Purple |
| Knee | Scaption | Purple |
| Knee | Incline Plus | Yellow |
| Knee | Victory | Purple |

Keep all seven checks on one screen with short cues. Save each check or undo immediately. Allow skipping the entire block or remainder and retain partial progress. Use no set rows, rest timer or lift progression. Show a weekly goal of two shoulder sessions. Count each submitted workout with all seven checks once, including early submissions. Active, abandoned and partially checked sessions earn no shoulder credit.

### Primer

Offer a standalone workout of about ten minutes. Start with Shoulder Activation, then do the three Hip & Core activation drills in order. Finish with one set each of seated hip flexor marches, side plank clamshells and Pallof presses using the targets and equipment below. Credit Hip & Core for positive work on all three of these final exercises. Score shoulders independently. Primer never earns knee PT or strength credit and leaves the next lift unchanged.

### Hip & Core

Offer a standalone workout with one round selected initially and a two-round option. Show the activation sequence once and the four strength exercises with the chosen round count. Allow approximately six minutes for one round or ten for two. In the runner complete activation once, then all four exercises in order before repeating the circuit. Rest is self-paced. Use the existing save, resume, skip, cancel, submit and midnight behavior.

| Block | Movement | Target | Equipment choices, default first |
|---|---|---|---|
| Activation | Lateral step | 10 steps each way | Blue band, bodyweight |
| Activation | Cowboy walk | 20 forward steps | Blue band, bodyweight |
| Activation | Drop step | 10 backward steps | Blue band, bodyweight |
| Strength | Seated hip flexor march | 8–12 per side, two-second pause | Bodyweight, blue band |
| Strength | Side plank clamshell | 7 per side | Bodyweight, blue band |
| Strength | Plank with alternating leg raises | 7 per side | Bodyweight, blue band |
| Strength | Pallof press | 10 per side | Purple cord, yellow cord, cable |

Full A ends with two sets each of marches and clamshells. Full B ends with one set of lateral steps and two sets of Pallof presses. Full C pairs its existing two sets of hanging knee raises with two sets of plank leg raises. Use the targets above for each new set. Keep Express, standalone Knee PT, stretches and primary lifts unchanged.

Show the block, a short movement cue and the count unit. One entry represents the number completed on each side or in each direction where specified. Record the equipment for each set separately from numeric weights. Carry the choice forward for the same exercise within the session. Allow bodyweight practice before using the heavy blue band.

Show a Monday–Sunday goal of two Hip & Core sessions. Award one credit per submitted session for at least one positive work set of each exercise in the same strength round, both movements of the integrated finisher or the three Primer core exercises. Activation alone, incomplete pairs or rounds, skipped or zero sets, abandoned sessions and active sessions do not qualify. Derive credit from recorded work so corrections update it. Hip & Core alone never advances the strength rotation or earns PT credit. Historical knee raises keep their original meaning.

### Upgrade and continuity

Install the templates under distinct IDs (`flex-a`, `flex-b`, `flex-c`, `knee-pt`, `hip-core`, `primer`). Add the seven Hip & Core catalog entries and a separate set equipment table. Compose finishers only for previews and new sessions. Resolve the original default plan to the new picker on read. Keep legacy templates, exercise IDs, equipment settings, pull-up targets and old session names. Historical Strength C retains its original name and exercises, including hip thrusts. Existing sessions continue from their snapshots under the normal save, resume and midnight rules. Never reseed, remap or recreate workout history on upgrade.

Before release, take a consistent SQLite backup and test the upgrade on a copy. Compare pre-existing rows, check foreign keys and integrity, reopen and check again. Verify historical recent-work charts and an in-progress session before rollout.

### Historical observations

The prior training document and workbook list bench 145 lb and overhead press 95 lb on Aug 4, 2026, Romanian deadlift 95 lb on Jul 19, 2026 and barbell row 115 lb on Jul 4, 2026. Keep these dated observations separate from completed sets.

The pull-up example of 20 total reps in earlier drafts was illustrative, not approved programming. Ask for a target on first use; allow actual-total logging with target unset. Do not silently convert 3 × 3–8 into an invented total.

The old combined “Front Squat / Trap DL” 132 lb observation stays in the import preview as unassigned, with its source/date. It cannot drive either exercise's suggestion until Jake identifies it. Only verified actual set details may be imported as sets. A load-only observation may populate an exercise performance with `record_kind=load_only`, actual load/date/source, no fabricated sets, and no eligibility for automatic progression.

Before import, inspect sources and show the mapping. Imports require a stable source key so rerunning does not duplicate data. Keep original files outside Git and preserve them.

Source files already located:

- `/Users/jacobsiddall/Downloads/jake_training_system_v1.docx`
- `/Users/jacobsiddall/Downloads/jake_lift_log_CURRENT.xlsx`
- `/Users/jacobsiddall/Documents/Codex/2026-08-22/referenced-chatgpt-conversation-this-is-an/outputs/01a02b09-9b4c-7b50-a4b6-0c48fb522de1/jake_training_tracker.xlsx`

## 4. One progression policy

Use rep-range double progression, preserving the original plan's top-of-range plus RIR criterion. Do not combine it with the distinct 2-for-2 rule. The engine runs when opening an exercise or requesting a preview, using history before that session's performed time.

### Most recent actual performance is the starting point

Use the latest completed performance of the exact exercise with matching load basis/unit and recorded work. A deliberate lighter session replaces an older heavier anchor. An override does not edit the template but the resulting actual work informs future suggestions.

- For consistent recorded work-set weights, use that actual weight as the anchor.
- For mixed work-set weights, use the lowest recorded weight among positive-rep work sets as a conservative product fallback; label it “mixed loads last time.” Do not increase automatically.
- A zero-rep-only attempt retains the attempted load as context and blocks an increase; ask Jake to adjust if appropriate. A later entry with missing actual weights blocks an increase rather than silently skipping it. Show the last known load/date as incomplete evidence if available.
- With no recorded load, ask Jake to choose it once. Never invent an initial load. Load-only imports may prefill a last-known load but cannot justify an increase.
- Bodyweight-only, total-reps, and timed exercises have no automatic load increases in v1. Weighted pull-up data can be logged; retain its last added load unless manually changed.

### Increase or hold

For set-based external-load work, increase only when the latest comparable performance has the same prescribed work-set count and rep range, every required work set is recorded at one load, every set reaches the rep-range maximum, and every required set has recorded RIR ≥ 2. Extra sets do not create eligibility or invalidate otherwise complete prescribed sets. Exclude warm-ups. Missing RIR or missing work means hold, with an explanation. RIR remains optional for logging; it is only required for automatic increase eligibility.

Increase by one configured increment, rounded to the practical load step. Retain original plan defaults: bench/OHP/row 5 lb; RDL/trap-bar/hip thrust/calf 10 lb. These are editable program defaults, not universal percentages. New or materially changed prescriptions hold the last actual load until there is comparable evidence. A marked pain/technique concern suppresses an increase; the app does not diagnose or prescribe an automatic pain-driven reduction.

### Time away: explicit prototype default

No source reviewed establishes a universal load-loss curve. Adopt a simple **product heuristic**, clearly labeled in Settings and suggestion reasons:

- Less than 14 calendar days since the exercise's latest recorded actual work: apply the ordinary increase/hold rule.
- At least 14 days: suppress the increase and prefill **90% of the latest actual load**, rounded down to a practical load. The user can override immediately.
- Do not compound repeated reductions without a newly performed workout. Refreshing the page does not reduce the weight again.
- If the timestamp is unknown, show last-known weight and request a choice; do not infer a gap. Unknown intervening loads cannot justify progression.
- Cap at the equipment minimum; explain if a 10% reduction is not achievable. For load below an equipment minimum, request the correct equipment/load instead of coercing the input.

The 14-day/10% default is a transparent, adjustable convention for this prototype, **not claimed as an ACSM or StrongLifts rule** and not a medical return-to-training protocol. StrongLifts supports the general break-aware deload interaction, not these exact numbers. This choice resolves the behavior without inventing a sophisticated model. Jake's response to the suggestion remains authoritative.

Examples: 145 lb bench, eligible with a 5 lb increment and a 6-day gap → 150 suggested. Latest actual session deliberately reduced to 125, not eligible → 125, never the older 145. Latest actual 145 and a 16-day gap, 5 lb step → 130 suggested. Changing 130 to 140 regenerates warm-ups from 140; actual logged work at 140 anchors the next recommendation.

## 5. Warm-ups and overrides

Reuse the existing tracker workbook's approximate ramp: equipment minimum × 8–10, 50% of chosen work weight × 5, 70% × 3, optional 85% × 1–2. This is inherited programming, not a newly validated universal formula. Bench/OHP/RDL can default to a 45 lb bar and 5 lb step, visibly editable. Jake's trap bar is 52 lb and its lightest practical total is 72 lb; these are editable persisted settings, alongside the practical total-load increment, warm-up toggle, and optional final ramp. Keep these fields in a collapsed section during normal workout use.

- Round percentage loads to the nearest equipment step relative to the configured minimum; tie goes down. Clamp to the minimum, then discard duplicate loads and any ramp at/above the chosen work weight. Do not discard the selected work set itself.
- Warm-ups reference the current chosen target, not the algorithm's suggestion. A set's independently edited actual weight records what happened; it does not silently revise the remaining targets.
- Before an exercise starts, generate its warm-up rows. On target change, keep completed warm-ups and regenerate pending ramps above the last completed warm-up load but below the new chosen work weight. If no such ramp remains, show the work sets; never invent a descending warm-up path.
- After a work set is logged, changing the chosen weight updates remaining work targets but does not automatically insert another warm-up sequence.
- Warm-ups can be skipped or their actuals corrected. They never count toward work progression or reported work-set volume.
- Before work starts, a manual warm-up can be logged whenever no generated warm-up is pending, even without a work target. Preserve those actuals when generating the remaining ramp.
- Bench at 145 with minimum 45, step 5, optional ramp on: 45 × 8–10; 70 × 5; 100 × 3; 125 × 1–2. At a chosen 135: 45; 65; 95; 115 with the same rep prescriptions.
- No automatic weighted ramp for total-reps bodyweight exercises or timed PT. Accessories default to warm-up off; simple ramp can be enabled when equipment is defined.
- Loaded compound exercises with confirmed equipment settings default to warm-ups on. Pull-ups and calf raises remain off by default. This is an editable app default, not a claim that those movements never need preparation.
- The canonical trap-bar exercise is named “Trap-bar squat” for future sessions. Existing session name and prescription snapshots remain unchanged history. An unstarted active trap-bar prescription may adopt newly confirmed equipment defaults so the original omission can be corrected before work begins.

## 6. Data model: six core tables

Templates describe future plans; dated sessions describe performed history. The active plan is a small settings object with a name and ordered template IDs. No separate program-version, recommendation, substitution, trend, or equipment tables are required in v1. Shared equipment defaults can live in settings; per-exercise overrides are scalar fields.

| Table | Purpose and essential fields |
|---|---|
| `exercises` | Stable `id`, `name`, `tracking_mode` (`sets`, `total_reps`, `duration`), `load_basis` (`external_total`, `per_hand`, `added_bodyweight`, `none`), unit, minimum/step, warm-up defaults, archived flag |
| `workout_templates` | `id`, name, plan label, active/archived state, sort order |
| `template_exercises` | `id`, template/exercise FKs, order, work-set count, rep min/max OR total-rep target OR duration min/max seconds, rest seconds, increment, warm-up settings |
| `sessions` | UUID `id`, nullable template FK, template-name snapshot, performed local date, optional UTC performed time, timezone, time precision, optional actual start/end, status (`in_progress`, `completed`, `abandoned`), entry source (`live`, `backfill`, `import`), unique optional import source key, notes, created/updated timestamps, revision |
| `session_exercises` | UUID `id`, session FK, actual exercise FK, prescribed exercise FK, order, name/mode/load-basis/unit/prescription snapshots, `record_kind` (`performed`, `load_only`), suggestion load/reason/policy version/evidence date, chosen target load, optional actual total reps/load/duration, status (`pending`, `completed`, `skipped`), optional concern/note/source |
| `sets` | UUID `id`, session-exercise FK, order, `kind` (`warmup`, `work`), optional prescribed-set ordinal, target load/rep min/rep max, actual load/reps, optional RIR and note, status (`pending`, `completed`, `skipped`), optional performed timestamp |

Store the ordered shoulder drills in the prescription snapshot and one row per checked drill in `shoulder_checks` with a session-exercise FK, one-based position and timestamp. The FK and position form the primary key. No existing session needs a backfill.

A separate `quad_stretches` table stores the local day, slot (1–3) and confirmation timestamp. The day and slot are unique together. Store no stretch-only workout sessions.

Use SQLite foreign keys, unique IDs and ordering constraints, transactions, and validation. Store one small `app_settings` record separately if convenient; it is configuration, not another behavioral subsystem.

### Value semantics

- Bench 145 lb means total loaded bar, including bar. Dumbbell per-hand loads must say “per hand.” Pull-up added load 0 means confirmed bodyweight-only, not zero bodyweight or zero work.
- Target/actual weights and reps are distinct. Original suggestion and chosen target are distinct. No separate override boolean is necessary; derive it from suggestion versus choice.
- Units and load basis are snapshotted on history; later catalog edits do not reinterpret old numbers.
- Set-based actual totals are derived from completed rows. Do not persist a second authoritative `actual_total_reps` at exercise level for set-based work.
- Total-reps performances store exercise-level target/actual totals and optional added load; they have no set rows. Duration mode stores target duration range, Done/Skip, and optional actual duration, with no rep/load fields.
- Missing actual values stay null. Completed sets may contain explicit zero reps; they are not skipped. Target attainment is derived, not a set status.
- Retrospective unknown sets are not synthesized. Date-only work is not assigned fictional seconds, duration, or timezone-adjusted midnight.
- Same-day ambiguous history and different prescriptions must be reported as such; do not claim exact ordering or performance equivalence.
- Cross-template exercise recency uses stable exercise identity. Skipped or merely planned work is excluded. Session completion and exercise completion are separate, so a partial/abandoned visit's confirmed sets remain real exercise history.
- Pull-up total-reps trends omit set distribution, rest, and sometimes added load/bodyweight. MCP must state that limitation and must not infer precise strength gains or total tonnage from it.

## 7. Phone reliability and private deployment

Use React/Vite, Express/Node, SQLite, and an ARM64 Docker image, matching the finance project's operational pattern. No dependency on OpenAI calls in the exercise runner.

- Serve `https://workouts.jakesiddall.com` privately through Caddy; trusted HTTPS is required for service-worker offline reopening. Use DNS-validated certificates when configuring the custom domain. Verify actual DNS-provider support during deployment. Do not copy the finance proxy's global `auto_https off` blindly.
- Tailscale remains the web/API access boundary. No public port forwarding or automatic Funnel fallback. Add the workout host route without changing finance behavior or mounting its data.
- Persist SQLite separately from the image. Health check, additive migrations, consistent SQLite backups, and one verified restore/rollback exercise are required before live use.
- Cache the app and active session on the phone. Save every confirmed edit in IndexedDB before showing “saved on this phone”; show “synced” only after Pi acknowledgment. First-ever offline launch is not supported.
- Retry on app opening, foregrounding, network recovery, and manual Retry. Do not depend on background sync. UUIDs prevent duplicate sessions/sets on retries. Use a session revision for optimistic concurrency: stale writes return conflict, never overwrite unseen newer data.
- For the single-user v1, a conflicting second-device session is read-only until Jake chooses/reconciles versions. Retain the unsynced local copy; no silent last-write-wins.
- Store a rest end timestamp; calculate remaining time on foreground/reload. Do not promise lock-screen alarms. Keep-screen-awake is best effort. A real iPhone test includes screen lock and switching apps.
- Validate mutation requests and reject unexpected origins. Read-only MCP annotations are descriptive; server code must enforce no writes.

## 8. ChatGPT integration: prove two separate outcomes

Detailed lifting access is required; HealthKit cannot substitute for it. Start with three read tools: `list_sessions`, `get_session`, `get_exercise_history`. Date filters, pagination, explicit units/bases, targets/actuals, warm-up classification, data-source labels, and missing-data limitations are required. No arbitrary SQL, bulk file access, writes, or access to finance data.

Preferred private connection to evaluate: OpenAI Secure MCP Tunnel, initiated outbound from a host able to reach the workout MCP service. It requires account permissions/workspace association, runtime credentials, and a supported client deployment. This is a candidate documented by OpenAI, not yet a verified entitlement or working Pi installation for Jake.

Milestone 0 tests:

1. From the intended ChatGPT interface, retrieve synthetic dated bench sets and accurately describe their progression.
2. In the same intended health conversation, determine whether the workout connector and existing Apple Health/Kaiser context are actually available together. Connector transport alone does not prove this.

A tunnel does not write lifting data into Health records or guarantee future chats remember it. Query the source again when needed. If same-conversation access is unavailable, record partial feasibility and explicitly choose a fallback with Jake; do not declare the holistic requirement complete. Public HTTPS + OAuth is a fallback proposal, not an approved automatic deployment.

Synthetic integration fixtures must remain separate from real history. A successful local tool test does not count as an end-to-end ChatGPT test.

## 9. Build order and acceptance tests

### Milestone 0 — integration feasibility

Execute INTEGRATION-CHECK.md before claiming the architecture meets the holistic-health requirement. While account access is blocked, prepare the schema/UI locally, but do not substitute a different chat experience without discussing the result.

### Milestone 1 — one complete workout

Implement schema, initial templates, Today selector, runner, warm-up override, optional RIR, total-reps pull-ups and PT completion. Tests: 145 suggested overridden to 135 recalculates the expected ramp; completed warm-up remains unchanged; set 4/6 is counted as four actual reps; null and zero stay distinct; pull-ups record a total with no invented sets.

### Milestone 2 — continuity

Implement the precise suggestion policy, recency, History/backfill/corrections, and Settings plan editing. Tests: recent deliberate 125 replaces older 145; no increase with missing RIR; 14-day boundary and no repeated deload; template edits preserve history; date-only/backfilled events sort correctly; ambiguous 132 lb never seeds a lift; editing an old session recomputes future suggestions; no repeated import.

### Milestone 3 — daily-use deployment

Private trusted HTTPS, offline resume/sync, no duplicate retry writes, clock-based timer, Pi storage/backup/recovery. Real iPhone test: confirm sets, disconnect Tailscale, continue, close/reopen, reconnect, verify exactly one of each record on Pi. Test stale second-device writes and restore a disposable database backup before enabling real use.

### Milestone 4 — real-data handoff

Implement the three read-only MCP tools against persisted data using the verified connection method. Query a real session and exercise history, ensure raw actuals match the UI, test missing/unauthorized access, and verify the agreed health-context workflow. No migration of synthetic fixture data to production.

## 10. Sources and evidence boundaries

- [ACSM 2009 progression position stand](https://pubmed.ncbi.nlm.nih.gov/19204579/) supports performance-based progression generally. It does not validate this app's exact RIR gate, fixed increments, or 14-day/10% heuristic.
- [StrongLifts progression settings](https://support.stronglifts.com/article/71-progression) provides precedent for explained progression and an adjustable return-from-break suggestion, not the exact prototype default.
- Warm-up percentages and original exercise prescriptions/rests come from the existing training tracker and its builder at `/Users/jacobsiddall/Documents/Codex/2026-08-22/referenced-chatgpt-conversation-this-is-an/work/lift_log_builder.mjs`.
- [OpenAI Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) documents private connectivity; account access and coexistence with Health integrations need live verification.
- [OpenAI connector testing](https://developers.openai.com/plugins/deploy/connect-chatgpt) describes testing actual tool discovery and invocation.
- [MDN service worker requirements](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API) explains HTTPS/secure-context requirements for offline support.

No new training target has been chosen for pull-ups, and no uncertain historic load promoted to a verified exercise. The approved PT movements and frequency are listed in sections 2 and 3.
