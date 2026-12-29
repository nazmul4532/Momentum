# Public beta plan

[Personal edition](../README.md) · [Development](development.md) · [Security](../SECURITY.md)

[Momentum Cloud beta](https://momentum.nazlab.workers.dev/) is live. The Worker uses a dedicated D1 database and Google client, Gemma 4 for chat and hourly cleanup. Preview URLs are off. The family service stays private. The dashboard shares Personal’s interface. Choose **Sync my progress** to keep workouts, weight logs, goals, preferences, memories and daily journal entries across devices, or keep everything in the current tab. Nothing imports from the PC automatically. Cloud chat uses the current request, recent questions and the last AI reply, training preferences and explicitly enabled context. Journal entries and weight records stay out of automatic prompts.

## Two release tracks

Keep main as Momentum Personal. Test shared changes there first. Use the separate public-staging checkout for the browser edition. Bring over reviewed shared changes with git cherry-pick -x, then rerun the staging checks. Keep credentials, Windows executables, account stores, logs, recovery keys, backups and family records outside staging. Git tracks source only. A separate branch is version control, never a privacy boundary. A push to a public remote publishes the source.

Build public releases from an explicit asset manifest in a clean directory. Never serve the repository root or deploy the existing Windows server. Avoid automatic publishing on push. Review a staging build with synthetic accounts, record the commit, retain the last good release and exercise rollback before promotion. Public fixes to shared code should also pass Personal tests before returning to main.

## Free beta path

1. Use [Cloudflare Workers Free](https://www.cloudflare.com/products/workers/) with static assets and an available [workers.dev hostname](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/). The planned host is `momentum.nazlab.workers.dev`. The shorter `momentum.neko.dev` requires control or delegation of the parent domain. There is no domain purchase in this plan.
2. Start with a guest-only, browser-local sandbox using a disposable sample profile. Provide guided workouts, timers, history and deterministic reports. Display a storage warning. Avoid collecting real journal or health data during the demo. No remote AI, auth, account database, sync, push notifications or payment integration in this phase.
3. Validate free account signup without a card before launch. Stay on Free. Decline billing, trials requiring payment information and automatic upgrades. Check [request and CPU limits](https://developers.cloudflare.com/workers/platform/limits/) again before launch. A failed quota check should turn off the feature with a clear message. Do not fail over to the home PC.
4. Separate public authentication from Windows owner setup. Replace local pairing, the private hostname whitelist, Tailscale controls, PC shutdown and drive management with a dedicated public API. No first-visitor owner. Use separate production OAuth credentials and exact HTTPS redirects. Review [Google production requirements](https://developers.google.com/identity/protocols/oauth2/production-readiness/policy-compliance) including branding and privacy disclosures. Preserve independent password login on Personal. Only add password accounts on public infrastructure with a suitable authentication service and a tested recovery flow within budget.
5. For synced accounts, evaluate [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) and available backup/export capacity first. Use per-account records with ownership derived from the verified session. Separate authentication, preferences, exercise logs, measurements and journals. Use server-side key management independent of Windows. Require explicit consent, defined retention, export/deletion, encrypted backups, tested restores, rate limits, session revocation and a privacy notice before collecting real personal data. Stop at guest mode if these cannot be delivered at zero cost.
6. Keep public AI optional. Evaluate a capped [Workers AI free allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/) only if signup requires no card and users explicitly agree to external processing. Default to offline planning. Set account and global quotas, limit concurrent work, bound input/output sizes and reject overage. Do not send private reports, weight history or journals. Provider limits can change.

## Free usage and availability

Track three separate account allowances. [Workers](https://developers.cloudflare.com/workers/platform/limits/) counts requests. [D1](https://developers.cloudflare.com/d1/platform/pricing/) counts rows and stored bytes. [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) meters inference in Neurons. A single Coach request can use all three. The Free AI allowance is 10,000 Neurons per UTC day. The five-per-user and 50-total daily limits are additional application controls. Keep the account on Free.

When only inference fails, show a temporary Coach outage and keep workouts available. Never bypass per-user limits. A future separately approved fallback could route eligible questions to an isolated, owner-enabled GPU worker only with visitor consent. An exhausted request or database limit can prevent the website itself from working. GPU failover cannot address that.

## Optional GPU experiment for trusted testers

Keep this disconnected by default. A public GPU service would consume home electricity, bandwidth and VRAM, expose visitors' requests to the host, and only work while the PC is awake. An outbound-only client reduces network exposure but still processes untrusted data. Prefer a dedicated isolated machine before allowing strangers.

- The public app authenticates users and enqueues small expiring jobs. Reject arbitrary URLs, commands, tools, model names, downloads, files and oversized inputs. No desktop credentials or family service bindings in the queue.
- A separate sandboxed worker with no access to family storage, private network services or user files polls over outbound HTTPS using a narrow, revocable credential. Never forward a router port, expose Ollama, route requests through the Personal app or share its Windows identity. Use a pinned local model, one job at a time, strict time limits and bounded retries.
- Bind each job and result to one account, consume once and expire rapidly. Keep request bodies out of logs. Explain who can see prompts. No personal analytics by default. Avoid per-second polling against free request limits.
- Require independent enablement on both ends and an expiring local lease. Wire the owner's local kill switch into the separate worker before connecting it. Pausing should cancel jobs, terminate the worker, invalidate the lease, expire stale results and prevent restart until explicit resume. Default to disabled on disconnect or restart. Today's Admin control covers only the managed Personal worker.
- Before even an invite-only trial, test cancellation during inference, pause during startup, offline recovery, quota exhaustion, authorization boundaries, load while gaming and zero access to the family environment.

## Launch decision

Require explicit owner approval before deployment. Verify that a browser cannot reach private services, account A cannot read or change account B, unauthenticated visitors receive no personal data, static files contain no secrets, and timeouts, account deletion, backup restores, resource limits and rollback all work. Test mobile Chrome and desktop keyboard navigation. If any launch prerequisite requires a card, keep that feature disabled.

## Milestones tracked separately from the general roadmap

The limited beta is live. The [beta Worker and setup guide](https://github.com/nazmul4532/Momentum/tree/public-staging/cloud) live on public-staging. Google login succeeded on the hosted site. A separate synthetic prompt returned a complete answer from the live Cloudflare Gemma 4 binding.

| Priority | Completed | Remaining |
| --- | --- | --- |
| P0 | Read-only analytics, lifetime workout and exercise history, weight and habit trends, report permissions | None |
| P1 | On-demand evidence-based insights, dynamic report selection, in-chat charts | None |
| P2 | Separate builds, isolated Google sign-in and rate limits, optional cloud AI with daily quotas | Monitor free usage and account isolation |
| P3 | Hosted beta with shared dashboard and Google sign-in | Monitor quotas and verify multi-device recovery |

The P1 observations are recalculated for each report. No inferred personality dossier is stored. Guest staging commit eebc7cb reuses the 120 movement definitions, poses and cat artwork. It adds a separate memory-only trainer and three quick sessions. The five-file static bundle has no account APIs or AI connections. Verify the inventory and browser behavior after changes. The local static configuration disables provider preview and public routes. It has not been tested on a hosted platform.

The Worker serves an explicit build of the shared training dashboard, exercise player, planner, progress screens, diary, sounds, icons and install manifest. Sign-in is Google-only and registration is automatic. Administration uses a separate cloud role. Cloudflare AI suggests blocks from the exercise library. The app validates the blocks, applies equipment preferences and preserves locked days. Local AI controls, phone pairing, family requests and PC backup settings stay in Personal.

Synced data is encrypted by the Worker before writing to D1. This is server-side encryption. The Worker can decrypt a signed-in account’s records. Each journal day has a separate revision. Concurrent changes produce a conflict instead of silently overwriting another device. [Cloud operations](https://github.com/nazmul4532/Momentum/blob/public-staging/cloud/README.md) covers secrets, restore requirements and deletions.
