# Reliability review · 30 December 2026

[Priorities](roadmap.md) · [Restore instructions](recovery.md) · [Backup schedule](backups.md)

## Recovery and access

- **R1** Personal restored all three retained G: archives into disposable directories. Each took under one second on the host. The latest Personal archive at the time of the drill was from 02:29 Dhaka, about six hours old. Separate synthetic tests checked login and read-back of fitness data and journal versions.
- **R1 and R3** The public checkout's `tests/recovery.mjs` uses a local Worker harness with mock Google identities, SQLite, the actual backup module and disposable keys. It archives four synthetic accounts, applies later deletion and disable decisions, rebuilds a second database and checks fresh sign-ins, member isolation, journal revisions, weights, habits, memory data, writes and stale revisions. It switches back to the original fixture to verify rollback. The exercise took under three seconds locally. This is not a hosted D1 cutover or a recovery-time guarantee. In a real recovery keep access closed while reconciling later decisions. Disabling blocks sign-in. Deleting removes the old records but permits a new, empty registration.
- **R2** The 08:28 Dhaka manual run of the scheduled Cloud task returned success. Three Cloud snapshots on G: and three in the local folder passed in-memory restore checks including decryption and database integrity. The newest was less than one minute old at verification. At 09:09 Dhaka the paired backup task staged an encrypted archive. The private Google script verified its Drive readback and the Worker recorded the receipt. The owner confirmed restricted sharing and downloaded the archive. Its SHA-256 matched the source. The downloaded copy passed in-memory decryption, per-record authentication, foreign keys and SQLite integrity checks. No production records were overwritten. The CI test in cloud/drive.test.js simulates failed readbacks, alert deduplication, recovery and rotation. Neither actual email delivery nor subsequent trigger executions were confirmed by this drill. The installed mirror needs the registered disk. See [backup policy](backups.md).
- **R4** The local relay fixture tested an incorrect key, stale and reused credentials, a changed host key, sharing permissions, pausing an active member job, late answers, disconnect, concurrent jobs and a simulated 60-second timeout. It checked that the synthetic prompt marker stayed out of saved relay state. Production credentials were not rotated and the real host was not put to sleep.

## Everyday use and operations

- **W1 and W2** Chrome exercised preflight weights, extended rest, reload and resume, muted music and timer audio. Cloud exercises used intercepted requests against the Worker fixture. Dropped writes and expired credentials left the draft in the open tab. Reauthentication as the same user let it save. A competing write raised a conflict without replacing either the draft or the saved entry. Closing an unsaved tab can still lose work.
- **W3** A successful sync alone did not resolve failed AI requests. A later successful AI response cleared the incident. Tests used simulated delivery and checked the Teams card, incident log, email retry limits and stale scheduler states. The manual read-only scheduler check from the backup PC returned current. No live messages were sent. Independent always-on notification coverage is still pending.
- **W4** Review before broader promotion. Cloud account deletion removes live records but old backups may contain them. The operator can manage accounts, view verified email and process permitted AI requests. Fitness exports can contain saved memories. Keep disclosures consistent with these behaviors. A public support contact and professional review remain outstanding.

## Local coaching benchmark

25 synthetic turns per model on the same RTX 4060 Ti. The score measures the expected action category, not correctness of every answer or workout. Cold start is separate from talk latency. GPU deltas include other desktop activity. Working set is sampled host memory. No Workers AI calls were used.

| Model | Actions | Cold start | Median talk | Peak GPU increase | Peak working set |
| --- | ---: | ---: | ---: | ---: | ---: |
| Qwen 3.5 4B | 25/25 | 7.56 s | 1.44 s | 4,033 MiB | 1,832 MiB |
| Gemma 3 4B | 23/25 | 8.10 s | 1.53 s | 4,018 MiB | 1,883 MiB |
| Qwen 3 4B Instruct | 22/25 | 6.07 s | 0.92 s | 3,838 MiB | 1,231 MiB |

**C1** Qwen 3.5 is the preferred balance in this run. It still called a new dumbbell load perfect with little evidence. A repeat with revised instructions matched 25/25 actions but repeated the claim. The shared reply check now asks for experience and effort for a tested set of English load claims. The check is limited and cannot verify every language or recommendation. Model settings stayed unchanged.

**C2** Client checks covered two comparable easy sessions, incomplete work, old results, a hard day, changed load, available weights, both week starts and 128 protected-day combinations. These checks validate planning logic, not physical suitability.

## Interface and release

**C3** Chrome checked keyboard opening, Escape and focus return in Help center, reduced-motion and dark preferences, phone widths, landscape, doubled text, a half-size viewport and journal history. These checks cannot assess spoken screen reader output or a physical phone.

**C4** Packaging now launches the staged Windows binary with `--self-test` before installation. It checks bundled assets, saves and reopens a temporary profile, fitness record and journal entry without opening a listener. The native library gate remains in place. No public release or production rollback was performed. Roll back only to a verified build compatible with the current schema. Keep an untouched database copy before any migration.
