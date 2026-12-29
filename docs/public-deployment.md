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

Momentum caps AI attempts at 40 per account and 250 across the site per UTC day. Provider failures after reservation count. Cloudflare has separate [Worker](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/limits/) and [AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) limits. App caps do not guarantee zero cost. The built-in planner works during AI outages. Worker or database outages can prevent sign-in, loading and saving.

## Recovery

D1 [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) provides database recovery for [seven days on Free](https://developers.cloudflare.com/d1/platform/limits/). The window describes how far back you can restore. Saved records have no scheduled expiry. There is no independent automated D1 export. The [sealed key on G:](recovery.md#separate-momentum-cloud-key) alone cannot recover the database.

For an incident, restrict access, suspend writes and cleanup, record the current bookmark and preserve current data. Confirm the matching Worker key is available. Restoring overwrites the whole database. Reconcile later saves, deleted records and disabled accounts, invalidate restored sessions and login flows, then test decryption and isolation with synthetic accounts before reopening. Resume cleanup and check saves.

## Release flow

Personal uses the default `main` branch. Review shared changes on `public-staging`. Its `ops/build_cloud.py` combines selected web assets and the Cloud adapter into `cloud-build`. Only this directory is bound as static assets. Git pushes alone do not deploy the site. See the [Worker code and release checks](https://github.com/nazmul4532/Momentum/tree/public-staging/cloud). Keep family files and secrets out of the build.

## GPU fallback status

Cloud includes a switch at **Admin → GPU fallback**. It starts off. **PC not paired** means there is no host credential and no way for Cloud to deliver a job to the PC. The Cloudflare GPU binding is a coordination service and does not provide a rented GPU. No Windows service or startup task is required to use the regular Cloud site.

The server side uses a [hibernating WebSocket](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) in a SQLite-backed Durable Object. A future host helper would connect outbound over HTTPS-protected WebSocket and wait for a request. No router forwarding or public Ollama endpoint is needed. There is no polling for jobs. A separate Windows helper has not been activated. The Personal AI pause control only manages Personal.

After pairing, the admin must enable the relay. Each member can allow fallback in **Cloud account**. Eligible requests retry only after the provider fails, within the same app budgets. An admin can disable fallback, which rejects new jobs, cancels the pending response and signals the helper to stop. A disconnected PC, busy worker or 45-second timeout results in temporary unavailability. The relay holds at most one pending job in memory. The host could read the request and its context.

Before connecting a host, verify model isolation, host credential revocation, cancellation and unload on pause or disconnect, bounded GPU usage and recovery from outages. Use synthetic prompts for those tests. The Cloud switch alone cannot enforce unloading on a malfunctioning PC.
