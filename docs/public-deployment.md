# How Momentum Cloud is hosted

[Open the beta](https://momentum.nazlab.workers.dev/) · [Compare editions and saves](editions.md) · [Operator guide](https://github.com/nazmul4532/Momentum/blob/public-staging/cloud/README.md)

The public site runs on Cloudflare Workers with a dedicated Google client, D1 database and optional Workers AI binding. Your Windows app, Tailscale, GPU and removable drive can all be offline.

## From sign-in to a saved workout

1. **Browser.** The Worker handles requests before static assets. It serves public branding and sign-in, checks sessions for protected files and delivers the shared dashboard with Cloud account controls.
2. **Google.** Sign-in starts at `/beta/login`. Google returns to `/beta/callback`. The Worker verifies the identity, registers new accounts automatically and issues an eight-hour session. Renewing a session does not reset progress.
3. **Storage.** The browser requests existing data at `/beta/store`. A saved fitness record enables sync automatically. Otherwise the user chooses sync or temporary tab use. The server identifies the account by session. A tab's account code is a consistency check only.
4. **Coaching.** Requests to `/beta/ask` use Gemma 4 on Workers AI when available. The browser validates workout blocks and equipment. There is no forwarding to a home PC.
5. **Administration.** A separately configured admin manages accounts at `/beta/admin`. Disabling revokes sessions and preserves records. Deleting removes live account data, sessions and personal counters. An aggregate daily count remains. Later registration starts fresh.

## What D1 keeps

| Record | Contents |
| --- | --- |
| Account | Pseudonymous Google identifier, account code, creation time and disabled status |
| Fitness | One encrypted snapshot of profile, training days, weights and personal settings, including habits, notes and saved memories |
| Diary | One encrypted record per date with its own revision, current entry and up to five earlier versions |
| Operations | Sign-in flows, sessions and AI counters |

The Worker encrypts fitness and diary contents with AES-GCM bound to account and slot. The service can decrypt them. Account metadata, record dates and revisions remain visible to the database. Hourly cleanup at minute 17 UTC removes expired flows and sessions and past-day counters. It leaves saved workouts and journals intact and creates no backups.

Fitness writes start on change. Cloud also checks on returning to the tab and about every two minutes while visible. Conflicts can occur even for different workout dates because fitness saves share a revision. Journal conflicts are per date. Follow the [device handoff steps](editions.md#before-switching-devices).

**Capacity.** The handler accepts up to 900,000 bytes per storage request and 5,001 records per account including the fitness snapshot. Each diary entry allows 20,000 UTF-16 code units. A long training history can eventually exceed the request limit because the whole fitness snapshot travels on save. Monitor payload size and split history into smaller records before reaching that limit.

## AI and availability

Cloudflare receives the question and can receive recent questions, the last AI reply, companion name, training preferences and enabled context. Journal entries and weight logs stay out of automatic prompts. Text typed into chat goes with the request.

Momentum caps AI attempts at five per account and 50 across the site per UTC day. Provider failures after reservation count. Cloudflare has separate [Worker](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/limits/) and [AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) limits. App caps do not guarantee zero cost. The built-in planner works during AI outages. Worker or database outages can prevent sign-in, loading and saving.

## Recovery

D1 [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) provides database recovery for [seven days on Free](https://developers.cloudflare.com/d1/platform/limits/). The window describes how far back you can restore. Saved records have no scheduled expiry. There is no independent automated D1 export. The [sealed key on G:](recovery.md#separate-momentum-cloud-key) alone cannot recover the database.

For an incident, restrict access, suspend writes and cleanup, record the current bookmark and preserve current data. Confirm the matching Worker key is available. Restoring overwrites the whole database. Reconcile later saves, deleted records and disabled accounts, invalidate restored sessions and login flows, then test decryption and isolation with synthetic accounts before reopening. Resume cleanup and check saves.

## Release flow

Personal uses the default `main` branch. Review shared changes on `public-staging`. Its `ops/build_cloud.py` combines selected web assets and the Cloud adapter into `cloud-build`. Only this directory is bound as static assets. Git pushes alone do not deploy the site. See the [Worker code and release checks](https://github.com/nazmul4532/Momentum/tree/public-staging/cloud). Keep family files and secrets out of the build.

## Optional GPU experiment for trusted testers

Keep this disconnected by default. A public GPU service would consume home electricity, bandwidth and VRAM, expose visitors' requests to the host, and only work while the PC is awake. An outbound-only client reduces network exposure but still processes untrusted data. Prefer a dedicated isolated machine before allowing strangers.

- The public app authenticates users and enqueues small expiring jobs. Reject arbitrary URLs, commands, tools, model names, downloads, files and oversized inputs. No desktop credentials or family service bindings in the queue.
- A separate sandboxed worker with no access to family storage, private network services or user files polls over outbound HTTPS using a narrow, revocable credential. Never forward a router port, expose Ollama, route requests through the Personal app or share its Windows identity. Use a pinned local model, one job at a time, strict time limits and bounded retries.
- Bind each job and result to one account, consume once and expire rapidly. Keep request bodies out of logs. Explain who can see prompts. No personal analytics by default. Avoid per-second polling against free request limits.
- Require independent enablement on both ends and an expiring local lease. Wire the owner's local kill switch into the separate worker before connecting it. Pausing should cancel jobs, terminate the worker, invalidate the lease, expire stale results and prevent restart until explicit resume. Default to disabled on disconnect or restart. Today's Admin control covers only the managed Personal worker.
- Before even an invite-only trial, test cancellation during inference, pause during startup, offline recovery, quota exhaustion, authorization boundaries, load while gaming and zero access to the family environment.
