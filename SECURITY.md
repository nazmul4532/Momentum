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

## Runtime review on 2026-12-29

Both the Python dependency lock and the installed build environment passed pip-audit. Native libraries need separate checks. The current CPython runtime uses OpenSSL 3.5.10 and the cryptography wheel uses OpenSSL 4.1.1. The December 22 notices list CVE-2026-120664 and CVE-2026-95690 for both branches, plus CVE-2026-121481 for 4.1. Momentum uses HTTPS over TCP, standard certificate verification and bounded inputs. No DTLS, certificate-error-accepting verification callback or direct EVP_EncodeBlock use was identified in application code.

Track [OpenSSL 3.5](https://openssl-library.org/news/vulnerabilities-3.5/) and [OpenSSL 4.1](https://openssl-library.org/news/vulnerabilities-4.1/). Refresh the Python build and cryptography wheel with patched upstream releases, verify both linked versions, rebuild both executables and repeat the isolation and recovery tests. The first fixed versions listed for these advisories are 3.5.11 and 4.1.2 respectively.
