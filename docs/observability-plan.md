# Momentum Cloud observability plan

The navigation change is live. The work below is proposed. See [Cloud operations](monitoring.md) for current rules and recovery steps. Keep operational data separate from member profiles and the journal.

## 1. Show the impact first

Keep the current Worker, D1 and Teams workflow. Start with a dashboard that answers three questions in order.

1. Can people sign in, save progress and use AI? Show each service with requests, successes, failures, limits, last activity and response times. Distinguish no traffic, stale monitoring and healthy traffic. Show the first available sample and last successful check. Never infer uptime from successful requests alone.
2. What changed? Show a shared time axis for traffic, failures, slow responses, incidents and releases. Default to 24 hours with 1h, 6h and 48h choices. Keep a compact list on phones. Selecting a point opens the matching log window.
3. What should I do? Show active incidents with age, last observation, effect on users, suggested action, delivery status and a link to filtered evidence. Keep rules, acknowledgements and history in Alerts. Keep host controls in AI & GPU.

Start with existing counters. Calculate percentiles only on demand over retained events, with the sample count. With fewer than 20 samples show individual timings or a range. Distinguish total AI time from host time. Exclude manual tests from user traffic. Keep manual refresh as the default.

## 2. Correct misleading signals

- Count sync conflicts (409) and size rejections (413) separately from server failures. A conflict does not prove data loss. Track save and load outcomes separately.
- Separate Google cancellation or denial from token exchange and callback failures. Keep a raw count of rejected sign-ins, excluding them from service errors when the reason is known.
- Count AI attempts, successful replies, failed attempts rescued by the host, unanswered requests and throttles separately. Label the app budget separately from provider usage. Link the AI and GPU rows with a random per-request identifier that expires with the rows. Never use an account ID.
- Capture a fixed deployment version and allowlisted reason codes. Keep raw exceptions, headers, URLs, IPs, user text and secrets out of D1 and Teams. No raw SQL console. Validate the admin boundary for every query.
- Retain the current 48-hour event, 7-day aggregate and 30-day incident windows. Check actual rows read and written before increasing sampling or adding indexes. Bound queries by time and use pagination.

## 3. Tune notifications without hiding outages

Run new rules silently for seven days, retaining existing high-priority safeguards. Review against real traffic and synthetic failures before enabling. These are initial values, not guarantees.

| Condition | Suggested first response | Recovery |
| --- | --- | --- |
| Three consecutive server failures for one service in 30 minutes, or at least 10% failures with 20 or more attempts | High, link affected service and release | Two successful requests after the trigger and below threshold. Quiet traffic stays unconfirmed |
| Three or more AI replies over 15 seconds and at least 20% slow in 30 minutes | Warning with sample count and timing | Two measured intervals below threshold |
| Five sync conflicts in 30 minutes | Dashboard warning with recovery help | No more conflicts in a measured interval |
| Host offline with fallback enabled for two checks | Warning. Escalate only if AI replies are failing | Successful host status check or mark deliberately disabled |
| Backup failed or last verification older than 36 hours | High with last verified time and recovery instructions | Fresh verified snapshot for that destination |
| No scheduler check for 35 minutes or Teams delivery exhausted | Independent email if configured | New heartbeat or successful delivery |

Use one open incident per rule and service. Group related changes. Allow acknowledgement and a timed mute with expiry. Keep critical backup failures visible. Send one recovery and distinguish cleared, disabled and waiting for evidence. Retry abandoned deliveries using a short lease. Preserve an incident ID across retries and expose the last attempt. Webhook acceptance does not confirm chat delivery.

## 4. Check from outside the app

The Worker cannot report its own complete outage. After the owner approves the private Google script, use its independent timer and email path to check the scheduler and alert delivery. Add a lightweight readiness check that exercises a bounded database read without exposing internals, signing in, invoking AI or using the GPU. Track the last successful restore drill separately from successful backup creation. Until independent checks are active, show that coverage gap.

## Verification before rollout

Use synthetic traffic in CI for no data, low volume, canceled sign-in, concurrent saves, host rescue, combined failures, quiet periods, muted incidents, retries, stale scheduler, recovery and expired logs. Test mobile navigation and incident deep links. Confirm members cannot read telemetry and seeded secrets never reach storage or notifications. Compare D1 usage and dashboard response time before and after each phase. Roll back individual rules without disabling monitoring.
