# Momentum security

Report security issues privately to the repository owner. Include the affected revision and a minimal description. Keep account data, cookies, backup keys, access codes, Google credentials and private network details out of reports and commits.

## Trust boundaries

- Windows desktop is the primary deployment. Keep the Windows account, browser profile, operating system and local AI runtime patched. The host account can access the family database and recovery material. Separate app accounts do not isolate data from a compromised PC.
- The web service binds to loopback by default. Phone sharing is opt-in and pinned to the configured private Tailscale network. Restrict access in Tailscale to intended devices. Do not forward ports or expose this HTTP service on the public internet.
- Requests require an accepted host. Mutating browser requests require the matching origin. Account access uses server-side sessions scoped to a peer and local or remote mode. Owner operations are restricted to the host. Do not log authorization headers, callback URLs, account bodies or coaching prompts.
- Bind SQL values using parameters. Derive record ownership from the authenticated session. Keep schema changes compatible with ops/backup.py and test recovery before deployment.
- Treat AI output, imports, user names, filenames and diary entries as untrusted text. Use textContent, form values or escaping appropriate to the output context. The CSP permits local scripts and inline styles. Keep the asset list explicit and free of secrets.
- Passwords use salted PBKDF2 verifiers. Windows DPAPI protects workout records, diaries and Google configuration locally. Account names and metadata remain visible in SQLite. Non-Windows source mode lacks Windows data protection. Use it for development with synthetic data or provide equivalent host protection.
- Review [recovery procedures](docs/recovery.md) before changes that affect data. The raw key is sensitive even with Windows access restrictions. Keep a separate secure copy. With the key and backups on one removable disk, treat the entire disk as confidential. The [backup file map](docs/backups.md) explains the recovery materials. Never commit a key or include it in the source archive.

## Local inference boundary

The Windows launcher starts Ollama with a [low-integrity token](https://learn.microsoft.com/en-us/windows/win32/secauthz/mandatory-integrity-control), reduced privileges, no inherited handles, a minimal environment and an ephemeral loopback port. Its child processes share a job that closes on shutdown. No normal-privilege fallback is allowed. Model files stay in the existing library. The worker uses `%LOCALAPPDATA%\MomentumCoach` for its writable profile, temporary files and GPU cache. Cold startup may take longer. Treat this cache as untrusted and keep it out of backups and Git.

Low integrity blocks writes to ordinary medium-integrity files on Windows filesystems that enforce integrity labels. It does not provide read isolation, an outbound network firewall or a guarantee against writes to other low-integrity locations or removable filesystems without Windows ACLs. Source mode with a separately managed Ollama instance does not get this launcher protection.

The model bridge accepts text messages and bounded replies. It rejects executable tool calls and uses a fixed loopback inference route with redirects and proxy inheritance disabled. App-owned controls can offer a local shortcut or draft a workout. A reply cannot execute a command, specify a file path to open or write, or approve a family request. Signing in, saving workouts and scheduled backups are separate application operations.

## Release checklist

1. Run ops/check.ps1 on Windows and inspect the Git staging area.
2. Audit the locked environment with pip-audit from a separate environment. Check Python, SQLite, OpenSSL, Windows, browser, Tailscale and Ollama security updates separately. Recheck monthly and before releasing. A clean advisory scan is limited to the versions and database available at scan time.
3. Rebuild with patched dependencies and run an isolated restore drill. Verify release hashes against a trusted source. Local executables are unsigned.
4. Update the locally installed recovery utility and recovery kit after changes. Keep the previously verified kit until the new restore succeeds.

## Runtime review on 2026-12-30

The previous Python runtime loaded OpenSSL 3.5.10. The binary cryptography 51.0.1 wheel included OpenSSL 4.1.1. The Windows release now uses one app-local OpenSSL build for both. It is a maintenance snapshot reporting **3.5.11-dev**, pinned to [upstream commit 03ac1828](https://github.com/openssl/openssl/commit/03ac1828829ae7f5cc5a382cf91856ec474dd3b0). This is a temporary source build before the stable upstream release.

- [CVE-2026-120664](https://github.com/openssl/openssl/commit/7b8b76968ed09e0d9b9e4a920f269c4b639953f9) and [CVE-2026-95690](https://github.com/openssl/openssl/commit/efa1372d949a1ceb61063aa4cd9fb89caeca1257) have upstream patches in the pinned revision.
- [CVE-2026-121481](https://openssl-library.org/news/vulnerabilities-4.1/#CVE-2026-121481) affects the former 4.1 runtime. The rebuilt cryptography extension links to the patched 3.5 DLLs. The old statically linked wheel must stay out of both executables.
- The snapshot also includes the fixes listed on December 29 for CVE-2026-136763, CVE-2026-107495, CVE-2026-133887 and CVE-2026-72896 on the [3.5 advisory page](https://openssl-library.org/news/vulnerabilities-3.5/).

The release gate in ops/check_native.py checks both runtime versions, pins the reviewed development binaries by SHA-256, then verifies the actual files inside both staged PyInstaller archives before installation. A previously installed stock build environment or a fresh install of requirements.lock alone still contains outdated native code. Neither is suitable for a release. The patched build environment passed pip-audit. The automated isolated restore and a two-way synthetic archive check passed. These checks do not cover unrelated Windows applications or guarantee the absence of vulnerabilities.

Follow [native build instructions](docs/development.md#native-windows-release) and replace this snapshot with current stable builds once available. Review new advisories and test both encrypted backup directions again. Do not overwrite a system-wide Python installation.

## Optional Cloud GPU host

See [host enrollment, key rotation and limitations](docs/public-deployment.md#enroll-or-replace-a-gpu-host). Keep the signing key and pairing credential out of Git and recovery archives. Anyone with access to the running host may see consented inference text. Journal contents and versions are excluded from automatic AI context.

## Cloud AI validation

The Worker validates question size, context fields, types, lists and ranges before charging the daily budget or calling a model. Model roles and instructions come from the server. Context and replies are untrusted text. Reject malformed or direction-spoofing controls, escape text at display time, and check workout choices against the browser catalogue before preview. Never give the model filesystem, command or account management tools. Prompt instructions alone cannot enforce authorization or prevent every misleading response.

Only Admin controls host access and direct tests. Members need the All members policy, an explicit backup processing choice and a Cloud AI failure. The relay rechecks policy at dispatch. Switching to Admin only cancels an active member request. The PC operator could read submitted context. Avoid copying sensitive text or secrets into chat. The host credentials still share a Windows account and input validation cannot protect them against malware running with that account’s privileges.
