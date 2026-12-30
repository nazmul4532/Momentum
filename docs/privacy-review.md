# Cloud privacy and launch review

30 December 2026 · Technical and policy review based on a Bangladesh operator. Confirm the operator, audience and applicable jurisdictions before broader promotion. This is not a legal opinion or a compliance certification.

## Public disclosures

Use the [public home page](https://momentum.nazlab.workers.dev/beta), [privacy policy](https://momentum.nazlab.workers.dev/privacy) and [terms](https://momentum.nazlab.workers.dev/terms) for the Cloud client. In Google Auth Platform → Branding, check the home page and both policy URLs. Preserve the callback URI. Confirm domain ownership if Google requires verification. Do not claim verification until the console confirms it.

| What was checked | Evidence and conclusion |
| --- | --- |
| Sign-in | cloud/google.js requests openid, email and profile. cloud/worker.js issues an eight-hour session, requires first-time users to agree before creating an account and can pass short-lived name suggestions. Google sign-in is independent of Drive backup authorization. |
| Data in storage | cloud/storage.js and cloud/support.js encrypt content with service-controlled keys. The operator can decrypt it. Support retains a thread even in tab-only mode. No end-to-end confidentiality promise is appropriate. |
| AI | cloud/browser.js builds context. Chat tools allow members to decline owner-PC processing when offered. Weight logs and journal entries are excluded from automatic prompts. Users can still type sensitive information. Check provider terms before changing models. |
| Deletion and recovery | A request requires review. Disabling leaves records intact. Deletion removes live records. Retired usage totals, operational events and historical snapshots have separate lifetimes. See [recovery](recovery.md) before reopening a restored database. |
| Fitness | The terms explain risk and limits of automated guidance. A general disclaimer cannot guarantee immunity or replace safe product design. |

## Open decisions before wider promotion

1. **Guardian permission.** Public registration remains available. A sentence in the terms does not verify consent. Determine how to obtain and record guardian authority before processing data where required, handle withdrawal and prevent unsupported enrollment. Do not infer age from Google names or collect identity documents without a justified process.
2. **Sensitive information.** Treat health-related records as potentially sensitive. Map processing purposes to an applicable legal basis, document what optional choices cover and record consent versions where needed. Test withdrawal and review cross-border processing by Google, Cloudflare, the owner’s PC and any backup operator. Confirm ongoing requirements with Bangladesh counsel.
3. **Contact and user rights.** Identify the responsible operator and monitor the signed-out inbox below. Define identity checks, handling times and escalation. A fitness export alone omits journal and account information. Never disclose account data based only on an account code.
4. **Retention and incidents.** Confirm database recovery windows and backup deletion timelines. Three snapshots is a count, not a fixed erasure deadline. Keep deletion decisions available during recovery and test that deleted accounts do not return. Document breach escalation, user notification decisions and provider contacts.
5. **Terms changes.** Save each release in Git. Before a new use of Google data, notify users and obtain any required fresh permission. New registrations store an encrypted receipt with the terms version and timestamp. Update signupVersion in cloud/worker.js when publishing revised terms. Older accounts have no retroactive receipt. Re-acceptance for material changes is a separate decision. A checkbox does not establish guardian authority or consent for optional data processing.

## References

- [Bangladesh Personal Data Protection Act 2026, official Bangla text](https://bdlaws.minlaw.gov.bd/act-print-1692.html), especially definitions, consent, children and data subject rights. Check commencement, implementing rules and exemptions in the authoritative text. [English translation for orientation](https://trw.co/wp-content/uploads/2026/12/personal-data-protection-act-2026-english.pdf).
- [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) and [OAuth branding requirements](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification).
- [Google Drive file permissions](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) and [offsite setup](monitoring.md).

## Design proposal for family access

[Duolingo’s privacy notice](https://api.duolingo.com/privacy) describes age-sensitive enrollment and parental involvement. [Strava’s teen defaults](https://support.strava.com/en-us/articles/15401723-what-are-my-privacy-control-defaults-on-strava-when-i-m-under-18) restrict certain features. [Strava support](https://support.strava.com/en-us/articles/15402179-how-do-i-contact-strava-support) provides a separate channel when users cannot log in. These are design references. Their legal basis, audience and consent processes may differ from Momentum’s.

Proposed flow, pending legal and product decisions:

1. Before collecting a new child’s Google profile, offer an age-band choice and a guardian-led route. Avoid storing birth dates unless needed. Do not infer adulthood from a Google account. Keep existing sign-in distinct from registration. Decide how to handle existing minors before activating this flow.
2. A guardian starts from their own authenticated account, reviews a short notice and chooses the permitted features. Confirm guardian authority using a method approved for the relevant jurisdiction. A working email address alone proves neither adulthood nor authority.
3. Bind the authorization to a child profile using a short-lived, single-use pairing code. Store minimum evidence of scope, authority check, notice version, time and revocation. Never publish identities. Keep the approval separate from agreeing to terms. Default to private guided movement without body weight goals, journals, voice, chat memory, health profiling or AI fallback until reviewed.
4. Provide a guardian dashboard to review permissions, withdraw approval and request deletion. Withdrawal must stop future collection and invalidate affected sessions. Test cancellation, expiration, duplicate pairing, unauthorized approval, guardian changes, age transition and restoration of revoked records.

### Questions for a Bangladesh privacy lawyer

Request a written scope and fee estimate before sharing documents. Provide public URLs, data categories and synthetic examples only. Ask which jurisdictions apply, which age or capacity thresholds and verification standards apply, which fitness features process sensitive data, what consent and cross-border safeguards are necessary, who must be identified publicly, and how quickly user requests and incidents must be addressed. Ask for a written list of required changes with citations and a follow-up review after implementation. Confirm whether any registration or specific certification applies. No professional opinion or certification has been obtained.

### Signed-out support procedure

Check **Admin → Support → Signed-out requests** daily. Visitors use [Help](https://momentum.nazlab.workers.dev/beta/help) and retain a private code to read one reply. Tickets expire after 14 days. They are separate from account data and excluded from application backups. A lost code cannot be recovered. The inbox accepts up to 30 new tickets per rolling day and 200 live tickets in total. Monitor capacity and arrange an independent contact channel before expanding.

Offer general recovery steps. Never confirm a user exists, reveal member details or make account changes based on this ticket. Direct login problems to Google recovery. Direct signed-in users to Help center → Contact us. Escalate cases where ownership cannot be verified, including disabled accounts, for independent verification. Do not solicit identity documents, passwords, Google codes or journal entries in this channel.
