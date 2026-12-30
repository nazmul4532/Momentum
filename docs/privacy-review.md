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
3. **Contact and user rights.** Identify the responsible operator and establish a monitored contact that works without login. The signed-in support inbox cannot serve locked-out users. Define identity checks, handling times and escalation. A fitness export alone omits journal and account information. Never disclose account data based only on an account code.
4. **Retention and incidents.** Confirm database recovery windows and backup deletion timelines. Three snapshots is a count, not a fixed erasure deadline. Keep deletion decisions available during recovery and test that deleted accounts do not return. Document breach escalation, user notification decisions and provider contacts.
5. **Terms changes.** Save each release in Git. Before a new use of Google data, notify users and obtain any required fresh permission. New registrations store an encrypted receipt with the terms version and timestamp. Update signupVersion in cloud/worker.js when publishing revised terms. Older accounts have no retroactive receipt. Re-acceptance for material changes is a separate decision. A checkbox does not establish guardian authority or consent for optional data processing.

## References

- [Bangladesh Personal Data Protection Act 2026, official Bangla text](https://bdlaws.minlaw.gov.bd/act-print-1692.html), especially definitions, consent, children and data subject rights. Check commencement, implementing rules and exemptions in the authoritative text. [English translation for orientation](https://trw.co/wp-content/uploads/2026/12/personal-data-protection-act-2026-english.pdf).
- [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy) and [OAuth branding requirements](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification).
- [Google Drive file permissions](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) and [offsite setup](monitoring.md).
