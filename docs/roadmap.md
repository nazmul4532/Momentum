# Momentum priorities and to-do list

[Home](../README.md) · [User guide](user-guide.md) · [Backup policy](backups.md) · [Recovery](recovery.md) · [Monitoring](monitoring.md) · [Observability plan](observability-plan.md)

[30 December drill results and model comparison](reliability-review.md)

Checked items passed the documented local tests. Production cutover and physical device behavior require separate validation. Keep the existing G: mirror while offsite setup is deferred.

**Next owner checks** · Test an Android installation and workout, check Admin → Support regularly and review [remaining privacy decisions](privacy-review.md). Google Drive awaits owner authorization. Leave live credential rotation and public release tags for a planned maintenance window.

| Order | Outcome | Tasks |
| --- | --- | --- |
| P0 · First | Recover records safely and protect member access | R1 to R4 |
| P1 · Next | Trust a workout, even across interruptions | W1 to W4 |
| P2 · After that | Improve coaching, usability and releases | C1 to C4 |

## P0 · Recovery and privacy

- [x] **R1 · Rehearse recovery in both editions.** Follow the [restore guide](recovery.md) against isolated targets. Verify archive integrity locally. Rehearse a fresh Cloud database with synthetic accounts and matching test keys. Confirm an owner and a member can each sign in, read their own workout and journal, and save a change. Verify disabled or deleted accounts stay blocked after reconciliation. Record the recovery time, snapshot age, missing prerequisites and rollback steps. Leave production untouched.
- [ ] **R2 · Prove an offsite copy works.** Confirm Drive authorization and the last successful copy. Check that only the intended owner can read the Drive folder. Retrieve an encrypted archive and verify it with the separately held recovery key. Simulate a missed copy and confirm an alert and recovery. Keep the existing G: backups until this works. No Google credentials in the repository.
- [x] **R3 · Test the account lifecycle.** Use two test members and an admin. Verify journal revisions, weights, habits, chat and exports stay separate. Disable a member with two active sessions, then delete the test account. Verify revocation, fresh registration, backup retention and administrator visibility against the documented policy.
- [x] **R4 · Test the GPU stop controls.** In a staging fixture, simulate replacing a helper credential, interrupt the connection during a job and switch off fallback. Verify new jobs stop, unapproved members stay excluded, retries are bounded and no prompt text reaches service logs. Confirm the planner still works with all AI unavailable.

## P1 · Daily use and operations

- [ ] **W1 · Run an Android workout end to end.** Install from Chrome, test a real timed move with music muted, add 10 seconds of rest, answer a call or lock the screen, then resume. Check audible cues, saved kg, active versus rest time and completion on desktop. Document device and browser limitations.
- [x] **W2 · Protect unsaved edits across devices.** Simulate a dropped connection, an expired session and simultaneous journal edits. Confirm users can recover the draft without silently overwriting a newer entry. Verify that switching from tab-only to sync preserves the current workout.
- [ ] **W3 · Incident checks passed in simulation. Independent delivery pending.** Distinguish no traffic from stale monitoring. Trace a simulated failure through detection, Teams delivery, the filtered service log and recovery. Verify a quiet period produces no false recovery. Check email separately if enabled. Test scheduler failure from outside the Worker within the free budget.
- [ ] **W4 · Resolve the open items in the [public launch review](privacy-review.md).** Monitor the in-app inbox for deletion and privacy requests. Check the terms and privacy disclosures against actual retention, backups and AI processing. Have a qualified lawyer review them before wider promotion.

## P2 · Coaching, design and releases

- [x] **C1 · Benchmark realistic conversations locally.** Extend [conversation drills](../tests/conversation_drills.py) with vague follow-ups, goals versus history, date boundaries, equipment changes and unrelated questions. Compare wrong actions, clarification quality, response times, peak RAM and VRAM. Keep the same prompts for comparisons and avoid spending Cloud AI quota.
- [x] **C2 · Validate adaptive plans.** Test easy and difficult sessions, skipped days, changed dumbbell sizes and a partial week. Verify suggestions use completed work, preserve logged days and require confirmation before replacing a plan.
- [ ] **C3 · Review accessibility and navigation.** Check keyboard focus, screen reader labels, reduced motion, text zoom, dark mode and phone landscape. Complete a workout, find a journal revision and switch between Help center sections without losing access to close or save.
- [ ] **C4 · Local package and fixture rollback tested. Hosted release pending.** Build a draft Windows release, check its dependencies and checksums, and test it with a disposable profile. Rehearse a Cloud rollback with schema compatibility checks. Record the tested version and deployment steps for each edition.

## Already shipped

- [x] Separate Personal and Cloud storage, account controls and encrypted backup tools.
- [x] Guided workouts, optional weights, timer previews, extended rests and interrupted workout checkpoints.
- [x] Journal history, habits, weight trends, companion customization, badges and weekly planning.
- [x] Cloud monitoring, per-rule status, Teams integration and optional GPU fallback controls.
- [x] Searchable guide, FAQ, six-step tour, separate About Us and edition-specific terms.
- [x] Browser regression checks, dependency checks and GitHub Actions on both branches.

## Keeping this list current

When completing an item, link its test result or drill report and include the date and edition. Keep private records, keys and credentials out of reports. Check both editions for shared changes. Track a failed check under the same task until it passes.
