# Momentum

Private family fitness companion for Windows, with a browser interface, optional phone access over Tailscale, and local coaching via Ollama.

**Open Momentum.exe** for the desktop app. On a fresh checkout, build it first. The executable, local account data and backups stay outside Git.

- [User guide](docs/user-guide.md) covers accounts, training, coaching and phone access.
- [Backup and recovery](docs/recovery.md) covers the Windows task, recovery key and restore procedure.
- [Security](SECURITY.md) describes trust boundaries and maintenance checks.

## Repository

| Path | Purpose |
| --- | --- |
| backend/ | Python HTTP server, account storage, Google sign-in, planning and Tailscale access |
| desktop.py | Windows launcher and local AI process management |
| web/ | Client modules, styles, exercise diagrams and playback assets |
| ops/ | Recovery utility, task installation and test runner |
| tests/ | Isolated database, application and HTTP tests and the atlas exporter |
| docs/ | User and operator instructions |
| requirements.in, requirements.lock | Direct dependencies and hashed Windows build lock |

## Build and check

Use a current patched Windows x64 Python 3.14 release (at least 3.14.11), PowerShell and Node.js for tests. Run in the repository root.

~~~powershell
.\build.ps1
.\ops\check.ps1
~~~

The build creates an isolated environment in %LOCALAPPDATA%\MomentumBuild, Momentum.exe in the root and MomentumBackup.exe in dist. Use the environment's python.exe with -m backend.server --no-browser to develop locally. Use test accounts in an isolated Windows profile for manual tests. Automated tests create temporary stores.

For release builds start with a clean environment, review changes to requirements.in and regenerate requirements.lock with uv pip compile --generate-hashes --only-binary :all: --no-header requirements.in -o requirements.lock on the supported interpreter. Run the tests and dependency audit. Rebuild and reinstall the backup task after changing the recovery utility. New client assets must be listed in backend/server.py before packaging.

## Before committing

Review git status --short and git diff --cached. Keep exports, recovery keys, client credentials, browser records, audio masters, local executable builds and private network configuration out of version control. Only publish assets you have permission to distribute. The recovery kit on the removable disk is separate from the source tree.
