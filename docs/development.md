# Build and maintain Momentum

[Back to the project](../README.md) · [GitHub repository](https://github.com/nazmul4532/Momentum)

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

The build creates an isolated environment in %LOCALAPPDATA%\MomentumBuild, Momentum.exe in the root and MomentumBackup.exe in dist. Use the environment’s Python executable to start the development server as shown below. Use test accounts in an isolated Windows profile for manual tests. Automated tests create temporary stores.

For release builds start with a clean environment, review changes to requirements.in and regenerate requirements.lock with uv pip compile --generate-hashes --only-binary :all: --no-header requirements.in -o requirements.lock on the supported interpreter. Run the tests and dependency audit. Rebuild and reinstall the backup task after changing the recovery utility. New client assets must be listed in backend/server.py before packaging.

## Development server

~~~powershell
& "$env:LOCALAPPDATA\MomentumBuild\venv\Scripts\python.exe" -m backend.server --no-browser
~~~

Visit `http://127.0.0.1:8765/` and stop with Ctrl+C. The source server shares the current Windows user's data directory with the desktop app. Close the desktop app first. Server shutdown does not trigger the Windows desktop exit backup. The source launchers require the active Python environment to have the necessary dependencies. Non-Windows source mode lacks Windows protection for stored records.

## Release and recovery kit

Follow the [security checklist](../SECURITY.md). The [backup installer](backups.md) is separate from building the executable. Confirm that the recovery kit, documentation, utility and checksums match a trusted release before relying on them.

## Before committing

Review git status --short and git diff --cached. Keep exports, recovery keys, client credentials, browser records, audio masters, local executable builds and private network configuration out of version control. Only publish assets you have permission to distribute. The recovery kit on the removable disk is separate from the source tree.

## Coach navigation

Coach reads available navigation buttons and dialog launchers through `coachDestinations()` in `web/coach-tools.js`. Give new screens a short static label and an optional `aria-description` describing their purpose. For nested sections, expose a permission-aware `coachSections` function on the launcher. Keep names, form values and account data out of menu metadata.

Only expose controls that open a view. The client checks the current menu again on click. Keep all permission checks on the server. In Auto, a short local model call can suggest an optional tool. Ordinary conversation uses plain text with workout context and recent turns. Only app help needs a second screen selection. Structured cards fall back to plain text when parsing fails. Keep restricted destinations recognizable for help, and use the authenticated session to decide which shortcuts are allowed. The browser computes personal activity cards locally. Auto can pass an indirect workout request to the existing preview flow. Chat skips tool selection and stays text-only.

When testing coaching, use disposable owner and family sessions. Check a multi-turn conversation about motivation, a request for advice without editing, a question about the selected routine, an explicit workout request, a non-fitness question and an owner-only task. Check the text, attached controls and whether a preview actually appeared. A correct tool label alone does not establish a useful reply.

### Evaluating conversations

On Windows, run `python tests/evaluate_coach.py gemma3:4b` in the build environment for an optional live check. It starts the restricted local worker and uses synthetic data with no account database. It checks unexpected actions and prints replies for human review. Vary wording, include topic changes and follow-ups, and hold back some prompts from tuning. Look for inappropriate assumptions, factual errors and irrelevant tool suggestions. A clean run does not guarantee correct answers.

Auto selects general, training or app context. The general and app paths omit the structured workout log from the answer prompt. The current conversation and enabled companion memory can still contain fitness information. A user can always switch to Chat for a plain reply or Workout for a preview.
