# Cloud operations

[Admin](https://momentum.nazlab.workers.dev/beta/admin) · [Hosting](public-deployment.md) · [Recovery](recovery.md#cloud-archives)

[Observability plan and proposed thresholds](observability-plan.md)

## Notification templates

Teams and Google email use the same incident titles, thresholds, Dhaka timestamps, next steps and links to Admin. Each message groups changes by priority and lists other open rules. Google checks the current state every 15 minutes and can miss short incidents between polls. See Alert history for recorded transitions.

After changing rules or templates in Cloud, run `node ops/sync-alerts.mjs` from the repository root. Copy the complete `ops/google/Code.gs` into the existing private script and save. Preserve the manifest, properties and trigger. Run `verifyTemplate` for a connectivity check without sending mail or copying files. Run `testEmail` for one message to the script owner. Do not reinstall, pair again or deploy a web app.

Admin > Alerts shows the latest authenticated script poll, including manual checks. After 35 minutes it shows Overdue. Check Apps Script executions for failures. The poll verifies connectivity only. A Teams success means the webhook accepted the card. Check the destination to confirm delivery.

## Investigate a Teams alert

Choose **Open monitoring** while signed in as the Cloud admin. This opens the service log from one hour before the incident check through 15 minutes after it, limited to available history. The chart still covers the selected 24 or 48 hours. Mixed alerts open all services around the latest change. For a single rule use **Alert history → View incident log**. Select **Show full log** to widen the time range. If the incident has expired the page shows recent events with a notice. Delivery history lasts 30 days.

Each new request event includes a log number, Dhaka time down to seconds, duration, HTTP status and a short explanation when available. The number identifies a log row during retention. It does not identify a person or tie separate requests together. Older events have no diagnostic field.

| Symptom | First check |
| --- | --- |
| HTTP 429 | BURST indicates a short rate limit. For DAILY check the daily allowance and sign-in session. |
| HTTP 423 | Admin paused AI. New requests and GPU tests are blocked before budget allocation. Resume in Admin → AI & GPU. Existing requests may finish. |
| HTTP 503 | PAUSED means AI is disabled or unavailable. For LOCAL or HOST check the helper in AI & GPU. MODEL means no answer was available after routing. |
| Sign-in failed with HTTP 302 | The redirect itself succeeded. Check the adjacent Google stage. C1 indicates a missing cookie. G2 indicates client configuration and G3 indicates a rejected grant. |
| WORKER | An unexpected request error reached the handler. Reproduce in staging with synthetic input. |
| Backup or Drive | Check the last verified time in Monitoring, then the Windows task or private Apps Script execution history. |

For troubleshooting, share the event number, time, service and diagnostic code only. Avoid forwarding full browser URLs, headers or personal content. If Monitoring itself is unavailable, check the Worker deployment and D1 status in Cloudflare. A failed database or scheduler can prevent an event or alert from being recorded.

### What clears an incident

A spike in service errors, slow AI replies or GPU failures can fall below its threshold because traffic stopped. The most recent failure for each affected service must be followed by a successful response before Momentum reports recovery. For a slow AI reply, that response must also meet the latency threshold. An unrelated service, an idle host or an empty window cannot clear that evidence. Alerts show **Awaiting success** with the affected services. A deliberately disabled GPU can leave a previous failure awaiting evidence until its next successful request.

On the configured backup PC, run `python ops/check_scheduler.py` from the public checkout to query only the D1 scheduler heartbeat independently of the Worker. The check exits nonzero for missing, stale, invalid or unreachable readings. This is a manual probe. Continuous independent notifications require a separate monitor.

## Member directory

Users lists ten members per page, newest first. Filter by status or search part of a verified email address or account code. Search uses a form submission to keep addresses out of URLs. The Worker decrypts at most 100 matching-status identities per search. For larger directories, use Search next group. Choose Manage to verify the account before changing access. Disabling and deleting still require the full code.

## What to check

The Cloud Admin tabs have separate addresses. Only the administrator can open them.

| Tab | Purpose |
| --- | --- |
| [Monitoring](https://momentum.nazlab.workers.dev/beta/admin?tab=monitoring) | Check service health, response times and backup verification. |
| [Alerts](https://momentum.nazlab.workers.dev/beta/admin?tab=alerts) | Review active issues, rules, notification channels and incident history. |
| [AI & GPU](https://momentum.nazlab.workers.dev/beta/admin?tab=ai) | Review the daily budget, manage fallback and test the host. |
| [Users](https://momentum.nazlab.workers.dev/beta/admin?tab=users) | Identify a member by verified email or account code and manage access. |

Open **Admin → Monitoring**. Reload for current numbers. All displayed times are in Dhaka. The first check can take a full interval after a deployment.

The Worker measures Google callbacks, sync requests and AI requests. Select 24h or 48h. The chart groups the latest 96 or 192 quarter-hour buckets into 24 bars. Use Refresh to load the latest counters. Latency is an average in milliseconds at the Worker. Throttles are separate from service failures. Invalid requests and client conflicts are excluded. Host AI time measures local request duration including load and transport. It cannot tell how busy the GPU is in other apps. Failed attempts and client disconnects can be undercounted. Denials on Admin and host routes are sampled at most once per minute per Worker isolate. No IP, account identifier, URL, prompt, answer, journal or email is written to these counters.

The service log holds up to 48 hours of timestamped service names, fixed outcome labels and elapsed milliseconds. Filter by service or Issues, then use Older events to page through the results. AI requests that reach the PC have a separate GPU event. The log excludes raw messages, exception text, IP addresses, user identifiers and URLs. Earlier counters cannot reconstruct events from before log collection started.

D1 stores 7 days of aggregate counters and 30 days of state changes. The panel shows 12 changes per page. No external log or dashboard server is required. Monitoring uses the same Worker, Cron and D1 quotas as production. There is one counter upsert and one event insert per measured request, with an additional event for host processing and 96 scheduled invocations per day. [Cloudflare D1 usage](https://developers.cloudflare.com/d1/platform/pricing/) is metered by rows and storage. Check account usage as traffic grows.

Open **Alerts** to see all ten rules. Firing rules appear first. Expand a row for its priority, latest transition when recorded, suggested action and filtered service log. Refresh reads the last completed evaluation without invoking AI or running a new check. The scheduler overwrites one aggregate snapshot each 15 minutes. Event history records transitions.

**Healthy** means the last measurement was below threshold. **Pending** means one missing GPU check. **No traffic** means there were no relevant requests in the measured window. **Disabled** indicates an unpaired or switched-off integration. **Waiting** means no complete reading is available. After 35 minutes without a successful scheduled check, statuses become **Overdue** or **Last firing**. An overdue alert is not evidence of recovery.

| Alert | Trigger |
| --- | --- |
| Service failures | 3 in the last two complete 15-minute buckets |
| Slow AI | 3 requests over 15 seconds in those buckets |
| Host unavailable | Enabled but disconnected for two checks |
| Host request failures | 3 in the last two complete 15-minute buckets |
| Prolonged host requests | 10 cumulative minutes in those buckets |
| Rate limits or sampled access denials | 5 of either in those buckets |
| Daily AI cap | 200 of 250 requests since midnight UTC |
| Backup | Failed local job or no verification for 36 hours |
| Google Drive | No receipt within 36 hours when paired |
| Scheduler | Panel marked overdue after 35 minutes. The independent Google check can email during an outage. |

The rolling checks use complete buckets. Events fire on state changes. Direct delivery batches changes per channel and retries failed requests twice at 15-minute intervals. Delivery means a remote service accepted a request. It does not prove a recipient read it. A Worker or D1 outage can also prevent local monitoring. Check the independent script execution history.

## Provisioning

For existing installations check `PRAGMA table_info(service_log)` before upgrading. If the diagnostic column is missing, run `ALTER TABLE service_log ADD COLUMN diagnostic TEXT` once before deploying the Worker. On a fresh deployment apply cloud/schema.sql and cloud/monitor.sql to the matching D1 instance. Set the Cron trigger to `*/15 * * * *` in the ignored live config. Keep Worker logging off. The version-controlled default has no triggers or active routes. Deploy with the same Worker code and schema as production, separate D1, Google client, relay keys and notification destinations for a test environment.

The PC task **Momentum - Cloud backup** runs at 8 PM Dhaka time with missed-run catch-up. Its executable and sealed Cloud key reside in `%LOCALAPPDATA%\MomentumCloudBackup`. The recovery key is in `%LOCALAPPDATA%\MomentumRecovery`. A fresh setup needs the correct sealed key and matching recovery key, authenticated Wrangler installation, the backup executable and ops/install-cloud-backup.ps1. Retain a separate protected offline recovery kit. Never put either key on Drive. Anyone controlling the Windows account can potentially access local key material.

## Private Google backup and email

The current deployment was paired on 30 December 2026. The initial Drive download passed [recovery checks](reliability-review.md). The setup instructions below are for a fresh installation. Do not run install again on every backup. The trigger polls for health and changed snapshots every 15 minutes. Check the Executions panel in the private Apps Script project and the Drive verification timestamp in Admin. A check does not create a new snapshot when nothing changed.

### Who can access backups?

Copying the source gives no access. Two independent permissions must be set up.

* Google runs the [scheduled trigger](https://developers.google.com/apps-script/guides/triggers/installable) as its creator. Keep the project private and grant no editor access. An editor could change code that runs under your existing authorization. The script uses a Google access token for readback only at the Google Drive API. The Worker receives no Google credentials from this job.
* The script creates a separate random pickup token in Script Properties. An operator with Worker configuration access must register its fingerprint. Ordinary Momentum accounts and the Admin page cannot pair it. Anyone holding the actual token can fetch the latest encrypted snapshot and service summary or submit a false verification receipt. The token alone cannot decrypt the archive or open your Drive.

If the token may have leaked, disable pickup immediately by removing PICKUP_HASH from the Worker. Disable the Apps Script trigger and revoke authorization if the project may have been edited. Check the latest copy independently, then pair a fresh private project. Do not reuse the compromised token. Keep recovery keys separate from the script, the Worker and Drive.

### Setup

1. Open [Apps Script](https://script.google.com/home/projects/create) with the intended Drive owner. Keep the project private. Never deploy it as a web app or share editor access.
2. Copy [Code.gs](../ops/google/Code.gs). In Project Settings show the manifest and replace it with [appsscript.json](../ops/google/appsscript.json). Save. The manifest enables the advanced Drive service. For a custom Cloud project enable the Drive API there too.
3. Run **pair** and review Google’s consent screen. The script uses [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), current account email, outgoing [MailApp](https://developers.google.com/apps-script/reference/mail/mail-app), external HTTP and trigger management. It needs neither Gmail inbox access nor access to the entire Drive. Inspect the source before granting permissions. The token stays in Script Properties. Only its public fingerprint is printed.
4. In the public checkout run the command below and paste the fingerprint when requested. Check Task Scheduler for a successful backup. The tool sets PICKUP_HASH and starts the Windows job.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\ops\connect-monitor.ps1 -Channel Google
```

5. Run **install** in Google. Confirm the setup email, private Momentum Cloud backups folder and Drive verification in Admin. The independent check runs every 15 minutes. It sends one email to the executing Google account when the active alert set changes, including resolution. Two consecutive failed polls also trigger an alert. Check Apps Script executions for delivery errors. [Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas) apply.

The PC stages only the latest encrypted archive in D1 after a local restore check. The pickup credential permits downloading that ciphertext and fixed service summaries, and acknowledging a matching version. Protect it like a secret. The script verifies SHA-256 after download and Drive readback before moving older script-tagged files to Trash. Three current copies are retained. Drive Trash and offline archives can retain previous copies longer. The current staged file limit is 2 MB. An over-limit job reports failure and preserves local snapshots. The job requires Windows sign-in and working Wrangler credentials. A separate Google account takeover could delete Drive files. A compromised PC could affect future exports. Keep offline copies.

To disconnect, disable the script trigger, revoke its Google authorization, remove PICKUP_HASH from Worker secrets and remove the local drive.enabled flag. Remove staged ciphertext and receipts through the operator console after confirming the offsite retention decision. A Google OAuth refresh token or password is never required by Momentum for this integration.

## Teams

Every 15 minutes the Worker batches new incidents and recoveries into one Adaptive Card. Each item includes the rule, Dhaka time and severity. High priority covers failed backup checks, repeated access denials and service failures. Warnings cover GPU availability, latency, usage and limits. Active items include a suggested response. Open monitoring links to the incident window. Alert history opens the authenticated Alerts tab. Cards exclude user content, addresses and account identifiers.

Unchanged conditions stay quiet. Failed deliveries get up to two more attempts on successive checks while the event is current. A sent status means the webhook accepted the request. Check the Workflows run history if the chat has no message. Manual tests use the same template with a Test label and open the latest logs without creating an incident.

Create a [Teams Workflows incoming webhook](https://support.microsoft.com/en-us/office/create-incoming-webhooks-with-workflows-for-microsoft-teams-8ae491c7-0394-4861-ba59-055e33f75498) for the private chat. Use a workflow that accepts Adaptive Cards from an external webhook. Tenant policy may restrict this. The URL is a secret. Enter it only in the hidden local prompt.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\ops\connect-monitor.ps1 -Channel Teams
```

In Admin open **Alerts** and select **Test Teams** (or **Test direct notifications** if direct email is enabled). Confirm the message in Teams. Rotate a leaked webhook in Workflows and rerun the command. The Worker supports Microsoft HTTPS endpoints under logic.azure.com and environment.api.powerplatform.com. Redirects are refused.

Optional direct email uses RESEND_API_KEY and ALERT_EMAIL secrets. The default Resend test sender can only mail the account owner. Leave this off when using the Google trigger to avoid duplicate emails. No addresses, tokens or webhook URLs belong in Git.

## What runs where

* Windows Task Scheduler runs Momentum - Cloud backup at 20:00 Dhaka daily. It needs an interactive Windows session, catches up when available, and does not wake the PC. A failed task has two retries, 30 minutes apart. The backup job verifies the snapshot, stages encrypted data for Drive and mirrors to the registered G: disk.
* The Google Apps Script trigger runs in Google every 15 minutes. It checks health and copies changed archives, rechecking unchanged copies daily. It cannot run the Windows task. Two consecutive pickup failures prompt email. A successful Drive readback does not prove the source snapshot is fresh.
* The Cloud scheduler samples rules every 15 minutes. A reported backup failure or verification age over 36 hours can trigger a Teams alert at evaluation. Changes and recoveries send notifications. Cancelled and incomplete Google callbacks remain in the sign-in log and count as neither service failures nor recoveries. Earlier entries retain their original classification.
