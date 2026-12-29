# Optional hosted Coach beta

[Guest build](../README.md) · [Launch checklist](../docs/public-deployment.md)

Local tests only. The committed configuration disables hosted routes, preview URLs, sign-in and inference. Only the local static preview works without sign-in. The hosted Worker requires an invitation for all workout files. Reloading clears guest progress. Signing in opens a separate question page without importing or saving workouts.

## Check locally

From the staging checkout with Python, Node 22.19+ and Wrangler 4.177.0 available, run

```sh
python ops/build_guest.py
python ops/check_guest.py
cd cloud
npm ci --ignore-scripts
npm test
npm audit --omit=dev
wrangler deploy --dry-run --config wrangler.jsonc
```

Tests use synthetic identities, SQLite and a simulated AI response. No provider secrets are required. A dry run checks packaging only.

## Prepare a restricted hosted test

1. Obtain owner approval before deployment. Confirm a dedicated [Free account](https://developers.cloudflare.com/workers/platform/limits/) without payment details. Keep preview routes off. Use only this Worker with run_worker_first enabled. Never publish the standalone guest bundle. The sign-in page will be publicly reachable once routing is enabled.
2. Use an ignored wrangler.local.jsonc beside the checked-in configuration. Keep Worker name `momentum` and ORIGIN `https://momentum.nazlab.workers.dev`. Confirm the account subdomain before enabling a route. Keep both rate-limit bindings. Bind an isolated [D1 database](https://developers.cloudflare.com/d1/platform/pricing/) as DB and initialize it with schema.sql. Never copy Personal data or credentials.
3. Create a separate [Google web client](https://developers.google.com/identity/openid-connect/openid-connect) for testing with the exact redirect `https://momentum.nazlab.workers.dev/beta/callback`. Store GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as Worker secrets. Set BETA_INVITES as a Worker secret containing comma-separated primary Gmail addresses, initially only the owner. Never commit this list. Changing the list changes the session lookup key. Delete existing session rows when revoking access permanently so restoring an earlier list cannot revive unexpired sessions. Start with routes disabled, then set BETA_ENABLED to yes for the approved test. Verify signed-out requests cannot load the library or workout assets. Test consent, cancellation, expiry and sign-out with two identities.
4. Keep AI_ENABLED off until privacy disclosures, consent and the [free allocation](https://developers.cloudflare.com/workers-ai/platform/pricing/) have been checked. Bind Workers AI as AI and set AI_ENABLED to yes for approved tests only. Test outages, concurrent requests, cleanup and rollback before invitations. Revert both flags to no and remove routes to end testing.

## Data and limits

Google sign-in requests openid and email. Only verified, invited Gmail addresses pass. The list stays in Worker secrets and the address is omitted from D1. D1 stores temporary sign-in challenges (5 minutes), hashed session identifiers with pseudonymous account references (8 hours) and UTC-day counters. Scheduled cleanup runs hourly. The Worker does not persist prompts or replies. Submitted questions go to Cloudflare for processing. Keep personal information out of test questions.

[Edge limits](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) are local to each location. D1 separately caps AI attempts at five per account and 50 total per UTC day. Provider failures consume attempts. These limits do not guarantee a zero bill. Stay on Free and stop if a payment method is required. There is no fallback to the home PC.
