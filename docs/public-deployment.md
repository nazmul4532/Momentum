# How Momentum Cloud is hosted

[Open the beta](https://momentum.nazlab.workers.dev/) · [Compare editions and saves](editions.md) · [Operator guide](https://github.com/nazmul4532/Momentum/blob/public-staging/cloud/README.md)

The public site runs on Cloudflare Workers with a dedicated Google client, D1 database and optional Workers AI binding. Your Windows app, Tailscale, GPU and removable drive can all be offline.

## From sign-in to a saved workout

1. **Browser.** The Worker handles requests before static assets. It serves public branding and sign-in, checks sessions for protected files and delivers the shared dashboard with Cloud account controls.
2. **Google.** Sign-in starts at `/beta/login`. Google returns to `/beta/callback`. The Worker issues an eight-hour session to returning users. The **Sign up** link opens `/beta/join`. Agreement there is bound to the single-use Google flow. New users who start with **Continue with Google** instead continue to `/beta/signup` with an encrypted cookie and single-use registration valid for 15 minutes. The account and acceptance receipt are created together only after explicit agreement. Renewing a session does not reset progress.
3. **Storage.** The browser requests existing data at `/beta/store`. A saved fitness record enables sync automatically. Otherwise the user chooses sync or temporary tab use. The server identifies the account by session. A tab's account code is a consistency check only.
4. **Coaching.** Requests to `/beta/ask` use Gemma 4 on Workers AI when available. The browser validates workout blocks and equipment. The administrator controls whether members can opt in to host processing during outages. Regular members receive no per-request hardware status. The privacy FAQ identifies the processing service.
5. **Administration.** A separately configured admin manages accounts at `/beta/admin`. Disabling revokes sessions and preserves records. Deleting removes live account data, sessions and personal counters. An aggregate daily count remains. Later registration starts fresh.

See the [privacy review and Google branding checklist](privacy-review.md).

## What D1 keeps

| Record | Contents |
| --- | --- |
| Account | Pseudonymous Google identifier, account code, creation time, disabled status and encrypted verified email when available |
| Fitness | One encrypted snapshot of profile, training days, weights and personal settings, including habits, notes and saved memories |
| Diary | One encrypted record per date with its own revision, current entry and up to five earlier versions |
| Terms | Encrypted signup receipt with version and acceptance time for new accounts |
| Support | One encrypted thread per account, including tab-only users. Replaced after reply or expired 30 days after its last update |
| Signed-out support | Separate visitor_help table, encrypted ticket and reply, 14-day expiry. Excluded from application snapshots. Reapply cloud/schema.sql before deploying to an existing database. |
| Operations | Sign-in flows, sessions and AI counters |

The Worker encrypts fitness and diary contents with AES-GCM bound to account and slot. The service can decrypt them. Account metadata, record dates and revisions remain visible to the database. Hourly cleanup near the top of the hour removes expired flows and sessions and past-day counters. It leaves saved workouts and journals intact and creates no backups.

Fitness writes start on change. Cloud also checks on returning to the tab and about every two minutes while visible. Conflicts can occur even for different workout dates because fitness saves share a revision. Journal conflicts are per date. Follow the [device handoff steps](editions.md#before-switching-devices).

**Capacity.** The handler accepts up to 900,000 bytes per storage request and 5,001 training and journal records per account including the fitness snapshot, excluding support, terms receipts and admin email. Each diary entry allows 20,000 UTF-16 code units. A long training history can eventually exceed the request limit because the whole fitness snapshot travels on save. Monitor payload size and split history into smaller records before reaching that limit.

## AI and availability

Cloudflare receives the question and can receive recent questions, the last AI reply, companion name, training preferences and enabled context. Journal entries and weight logs stay out of automatic prompts. Text typed into chat goes with the request.

Momentum caps AI attempts at 40 per account and 250 across the site per UTC day. Provider failures after reservation count. Cloudflare has separate [Worker](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/limits/) and [AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) limits. App caps do not guarantee zero cost. The built-in planner works during AI outages. Worker or database outages can prevent sign-in, loading and saving.

## Recovery

D1 [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) provides database recovery for [seven days on Free](https://developers.cloudflare.com/d1/platform/limits/). The window describes how far back you can restore. Saved records have no scheduled expiry. The [daily encrypted archive](recovery.md#cloud-archives) covers synced records and accounts. The [sealed key on G:](recovery.md#separate-momentum-cloud-key) alone cannot recover the database.

For an incident, restrict access, suspend writes and cleanup, record the current bookmark and preserve current data. Confirm the matching Worker key is available. Restoring overwrites the whole database. Reconcile later saves, deleted records and disabled accounts, invalidate restored sessions and login flows, then test decryption and isolation with synthetic accounts before reopening. Resume cleanup and check saves.

## Release flow

Personal uses the default `main` branch. Review shared changes on `public-staging`. Its `ops/build_cloud.py` combines selected web assets and the Cloud adapter into `cloud-build`. Only this directory is bound as static assets. Git pushes alone do not deploy the site. See the [Worker code and release checks](https://github.com/nazmul4532/Momentum/tree/public-staging/cloud). Keep family files and secrets out of the build.

## GPU fallback

The Windows task **Momentum - GPU relay** starts on sign-in. The PC opens an outbound [WebSocket](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) over TLS to the Worker at `/relay`. A Durable Object coordinates one pending job. No port forwarding, public Ollama endpoint or job polling is needed. The Worker rejects unsigned requests before upgrading the connection. It checks a pairing token and verifies an ECDSA P-256 signature covering the method, URL and timestamp. Only the configured public key is accepted. A Durable Object transaction reserves each proof once with a 30-second freshness window. Keep the PC clock synchronized. Connections are selected by their enrolled key.

### Enroll or replace a GPU host

1. Disable fallback. End the relay task on the old PC and confirm its process has exited. Keep the old host disconnected during rotation.
2. On the intended Windows account, create the MomentumRelay directory in local app data. Use a new high-entropy RELAY_TOKEN in Worker secrets and its DPAPI-protected local counterpart in relay.dpapi. Keep credentials out of source control, backups and logs.
3. Run `python ops/pair_host.py` under that account. It generates or reuses signer.dpapi and prints only the public verifier. Configure this value as RELAY_PUBLIC_KEY in the deployment variables. For a suspected compromise, generate a new signer on a clean host. Reusing an existing signer does not rotate it.
4. Deploy the new configuration, install the matching helper and verify its connection. Enable fallback and run the admin GPU test. An absent or mismatched verifier prevents new connections. If the PC is compromised, revoke both credentials and end existing connections before enabling access again.

The credentials share one Windows trust boundary. Software running as the same Windows user may be able to use both. For a wider deployment, prefer hardware-backed non-exportable signing keys, a separate restricted OS account and an isolated GPU machine. Keep consent explicit and limit prompts to the minimum necessary. See [OWASP WebSocket guidance](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html) and [Cloudflare Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/).

### Admin and privacy controls

**Admin → AI & GPU → GPU fallback** controls the host. Select Off, Admin only or All members, then Save access. Narrowing access cancels any active member request. Members reload the app after access is enabled and choose whether to allow backup processing. Old preferences cannot grant permission. Chat tools lets them change their choice. The operator can read submitted requests and context. The app still checks account and daily limits before dispatching to either provider. If Cloud AI is unavailable they can use the built-in planner. In admin chat, open **Tools → Admin · My AI requests** to choose Cloud only, fallback to the PC, or a PC-only test for this tab. The test skips Workers AI but still sends requests through Cloudflare. App quotas apply. Use **Test local GPU only** in Admin for a fixed prompt. Monitor job counts, latency and whole-device GPU readings there.

The signed-in helper starts a dedicated low-integrity Ollama process on loopback for each job. It accepts bounded text, fixes the model to Qwen3 4B Instruct and offers no file, shell or browsing tools. The model job closes on completion, disconnect, pause or timeout. The local deadline is 55 seconds. After three failures the relay can cool down for five minutes. A busy or unavailable host can leave AI temporarily unavailable.

Low integrity restricts writes. It does not isolate all reads or network access. The helper itself runs under the Windows user. Treat the Cloud operator, helper and PC as trusted. Use a separate machine or VM for stronger isolation. Switching GPU fallback off requests cancellation and leaves the idle connection open. In Cloud Admin → AI & GPU, **Pause AI for everyone** blocks new AI requests across providers. Requests already dispatched may finish. Resuming keeps individual preferences and the GPU audience unchanged. To disconnect locally, disable and end the relay task in Task Scheduler and verify MomentumRelay.exe has exited in Task Manager. Personal's AI switch is separate.
