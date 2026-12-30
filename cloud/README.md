# Momentum Cloud operations

[Cloud quick start](../README.md) · [How hosting works](../docs/public-deployment.md) · [Storage choices](../docs/editions.md)

[Momentum Cloud](https://momentum.nazlab.workers.dev/) is live. The deployed Worker uses the shared training interface and a cloud-only browser adapter. Google verifies the identity. First-time users accept the terms on a separate signup page. No invitation is required. The account menu shows a code under Cloud account. Choose cloud sync for cross-device progress, or tab-only use for temporary workouts. Cloud and Personal databases are independent. The shared dashboard includes Profile, workouts, Progress, Journal, reminders and Neko. The mobile web manifest uses the shared black headband mascot.

Keep the checked-in configuration closed. The live configuration uses the ignored wrangler.local.jsonc, workers_dev enabled, previews disabled, the DB and AI bindings, both beta flags set to yes and hourly cleanup. Bind the SAVE_LIMIT rate limiter alongside the login and AI limits. Use that configuration explicitly for approved updates. Deploying the checked-in defaults over the live Worker would turn off service.

## Check locally

From the staging checkout with Python, Node 22.19+ and Wrangler 4.177.0 available, run

```sh
python ops/build_cloud.py
node --check cloud-build/momentum.js
cd cloud
npm ci --ignore-scripts
npm test
npm audit --omit=dev
wrangler deploy --dry-run --config wrangler.jsonc
```

Tests use synthetic identities, SQLite and a simulated AI response. No provider secrets are required. A dry run checks packaging only.

## Provision a new environment

1. Obtain owner approval before deployment. Confirm a dedicated [Free account](https://developers.cloudflare.com/workers/platform/limits/) without payment details. Keep preview routes off. Use only this Worker with run_worker_first enabled. Never publish the standalone guest bundle. The sign-in page will be publicly reachable once routing is enabled.
2. Use an ignored wrangler.local.jsonc beside the checked-in configuration. Keep Worker name `momentum` and ORIGIN `https://momentum.nazlab.workers.dev`. Confirm the account subdomain before enabling a route. Keep the login, AI and storage rate-limit bindings. Bind an isolated [D1 database](https://developers.cloudflare.com/d1/platform/pricing/) as DB and initialize it with schema.sql. Never copy Personal data or credentials.
3. Create a separate [Google web client](https://developers.google.com/identity/openid-connect/openid-connect) for testing with the exact redirect `https://momentum.nazlab.workers.dev/beta/callback`. Store GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as Worker secrets. Google test-mode restrictions can still apply until the OAuth project is ready for production. Start with routes disabled. For an approved sign-in test, apply `monitor.sql` to the matching D1 database, configure the interval `*/15 * * * *` for alerts and hourly cleanup and set BETA_ENABLED to yes. Confirm the cleanup schedule is active before admitting users. Verify signed-out requests cannot load the library or workout assets. Test consent, cancellation, expiry and sign-out with two identities.
4. Keep AI_ENABLED off until privacy disclosures, consent and the [free allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/) have been checked. Test [Gemma 4](https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/) with synthetic prompts first. Bind Workers AI as AI and set AI_ENABLED to yes for approved tests only. Test outages, concurrent requests, cleanup and rollback before launch. Revert both flags to no and remove routes to end testing.

## Update the existing deployment

Use the existing database, Google client and Worker secrets. Preserve the original DATA_KEY. Replacing it without migrating records makes prior saves unreadable. Skip provisioning for normal releases.

1. Run the local checks above. Compare the target, route, flags, schedule and bindings against the current live configuration. Keep secrets outside source control.
2. For a release, run `wrangler deploy --config wrangler.local.jsonc` from the cloud directory. Record the deployed version and Git commit. Documentation-only changes need no deployment.
3. Verify the sign-in page, protected routes, sign-in and sign-out. With a test account, save a sample workout and journal entry, reload and check a second browser. Verify a different account cannot see them. Confirm tab-only changes disappear on reload. Use synthetic data for AI checks.
4. If the release breaks saves, suspend writes and investigate. For a code regression, roll back to a compatible Worker version. Database recovery is a separate [incident procedure](../docs/public-deployment.md#recovery).

## Data and limits

Google sign-in requests openid, email and profile. Google names prefill empty profiles during setup and remain editable. The accounts table stores a pseudonymous Google subject, random account code, creation time and disabled flag. The Worker stores the Google-verified member address in a reserved encrypted admin-email record, including for tab-only accounts. This record is included in encrypted backups and excluded from workout and diary APIs, profile suggestions and AI prompts. Authentication still uses the stable Google subject. D1 stores temporary sign-in challenges (5 minutes), hashed session identifiers with pseudonymous account references (8 hours) and UTC-day counters. Scheduled checks run every 15 minutes and cleanup runs hourly. See [service health](../docs/monitoring.md). The Worker does not persist prompts or replies. Gemma 4 receives the submitted request, training preferences, recent questions and the last AI reply and explicitly enabled context such as saved memories or goal names. The app keeps journal text and weight logs out of automatic prompts. Weekly planning sends scheduling constraints and selects from a fixed set of blocks. Keep personal information out of test questions.

[Edge limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) are local to each location. D1 separately caps AI attempts at 40 per account and 250 total per UTC day. Provider failures consume attempts. These limits do not guarantee a zero bill. Stay on Free and stop if a payment method is required. There is no fallback to the home PC.

## Encrypted sync and recovery

Apply schema.sql before enabling cloud saves. Configure DATA_KEY as an independent cryptographically random 32-byte value encoded in base64 and stored as a Worker secret. Save a protected offline copy before accepting writes. Never replace this key on an existing database without a migration. The [recovery guide](../docs/recovery.md#separate-momentum-cloud-key) covers the deployment copy.

The signed session selects the account. A tab supplies its account code as a consistency check, never as authorization. Each fitness record and daily journal entry is independently protected with AES-GCM and a fresh nonce bound to account and slot. The service can decrypt records, so this is not end-to-end encryption. Metadata includes account codes, dates, revision identifiers and sizes. Fitness payloads are limited to 900,000 request bytes, with 20,000 characters per journal entry and 5,001 records per account. Sync checks on tab activation and every two minutes while visible. Resolve stale edits explicitly. Fitness exports exclude the diary.

Cloudflare Time Travel covers the live database. See [independent backups](../docs/backups.md#independent-cloud-backups) and [GPU operations](../docs/public-deployment.md#gpu-fallback). Before a production recovery, close the routes, restore the matching D1 state and key, check subsequent deletions, and verify the expected accounts with synthetic records.

## Account administration

The administrator is configured independently of signup order. Sign in as the intended operator and copy the account code from the Cloud account panel. In the trusted D1 console look up the matching subject with `SELECT subject FROM accounts WHERE code='YOUR_CODE'`. Store that exact subject as the ADMIN_SUBJECT Worker secret. Keep the subject out of Git and chat. Without this setting, nobody has admin access. Reload the dashboard to see Admin.

Admin shows full verified member emails and Dhaka join times. Older accounts need a new Google sign-in. Until then, match the code in the member’s Cloud account. Both disable and delete require typing the code. Disable revokes sessions and blocks sign-in. Restore allows a fresh sign-in. Delete requires typing the account code and removes the account, encrypted records, sessions and personal usage counters together. An anonymous daily total still counts toward the global AI cap. The same Google identity may register again with a new code. Deletion does not touch Google or any Personal installation.

Cloudflare [D1 Time Travel](https://developers.cloudflare.com/d1/platform/limits/) retains recovery history for seven days on Free. Keep routes disabled during recovery, reconcile deletions and disabled accounts before reopening, and invalidate restored sessions.

Host access is managed under **Admin → AI & GPU**. Only admin tests can bypass the primary provider. See [member consent and host access](../docs/public-deployment.md#gpu-fallback) and [service log retention](../docs/monitoring.md).
