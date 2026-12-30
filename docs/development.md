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

Read [Native Windows release](development.md#native-windows-release) before setting up a new build environment. Use a current patched Windows x64 Python 3.14 release (at least 3.14.11), PowerShell and Node.js for tests. Run in the repository root.

~~~powershell
.\build.ps1
.\ops\check.ps1
~~~

The build creates an isolated environment in %LOCALAPPDATA%\MomentumBuild, Momentum.exe in the root and MomentumBackup.exe in dist. Use the environment’s Python executable to start the development server as shown below. Use test accounts in an isolated Windows profile for manual tests. Automated tests create temporary stores.

For release builds start with a clean environment, review changes to requirements.in and regenerate requirements.lock with uv pip compile --generate-hashes --only-binary :all: --no-header requirements.in -o requirements.lock on the supported interpreter. Run the tests and dependency audit. Rebuild and reinstall the backup task after changing the recovery utility. New client assets must be listed in backend/server.py before packaging.

### Native Windows release

Read [the security review](../SECURITY.md) first. This release uses the app-local interpreter at `%LOCALAPPDATA%\MomentumBuild\native3511\patched\venv\Scripts\python.exe`. The build and test scripts prefer it automatically. Keep the original Python environment separate. Do not reinstall the stock cryptography wheel over the patched one. On a fresh machine, the package lock alone cannot reproduce this temporary release.

Provisioning notes for maintainers

1. Start with a separate copy of x64 CPython 3.14.11 and a clean venv with the locked dependencies. All build tools are local to the build account. The reviewed build used MSVC 14.33 x64, Windows SDK 10.0.19041.0, Strawberry Perl 5.40.5.1, NASM 2.16.03, Rust 1.101.0 MSVC and maturin 1.17.3.
2. In an x64 developer shell, check out [the pinned OpenSSL source](https://github.com/openssl/openssl/tree/03ac1828829ae7f5cc5a382cf91856ec474dd3b0) by full commit ID. Verify HEAD and clean sources. Run `perl Configure VC-WIN64A shared no-tests no-module no-engine no-autoload-config` with absolute app-local `--prefix` and `--openssldir` outside the system directories. The build used `jom -j 6 build_generated` followed by `jom -j 6 libcrypto-3-x64.dll libssl-3-x64.dll`, with CL set to /FS. Copy these two DLLs into the private interpreter's DLLs directory. The OpenSSL upstream test suite is not included in this build.
3. Fetch the [cryptography 51.0.1 source distribution](https://pypi.org/project/cryptography/51.0.1/#files) and verify SHA-256 `1f763c5bcb70bd3edcf94ba085ea576de3e1f8ca77703b7c06838a67762d7483`. Use the distribution's Cargo.lock. Set OPENSSL_DIR and OPENSSL_LIB_DIR to the compiled source root, OPENSSL_INCLUDE_DIR to its include directory, OPENSSL_STATIC to 0 and OPENSSL_LIBS to `libssl:libcrypto`. Run `maturin build --locked --release -i <build-python.exe>` with the listed build requirements. Install only that wheel into the private environment using pip with --no-deps and --no-index. It requires both DLLs. For source-mode use, the private venv has a site-packages file named momentum_dll.pth containing the following single line.

~~~python
import os, sys; os._momentum_dlls = os.add_dll_directory(os.path.join(sys.base_prefix, "DLLs"))
~~~

4. Check the actual dependencies of _rust.pyd and _ssl.pyd, both runtime versions, provenance and hashes. Independent builds may have different timestamps or paths. The release gate rejects unknown snapshots. Review any changed pins separately against verified build outputs. Never accept a development version string alone.
5. Run `ops/check.ps1`, an isolated cross-version backup restore and `build.ps1`. The build checks the staged archives against the validated DLL and extension bytes before copying them to the release locations. Update both the recovery kit and local recovery utility. The original Python packages, global Windows installation and existing encrypted archives do not need modification.

For the next stable update, use an isolated build root, refresh the lock and confirm both OpenSSL versions against current advisories. Run the same checks before retiring the temporary environment. A package audit alone cannot verify the contents of a wheel.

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

Only expose controls that open a view. The client checks the current menu again on click. Keep all permission checks on the server. In Auto, a short local model call can suggest an optional tool. Ordinary conversation uses plain text with workout context and recent turns. For app help the model can select a screen from the current menu. Momentum then shows the menu description and path directly. Structured cards fall back to plain text when parsing fails. Keep restricted destinations recognizable for help, and use the authenticated session to decide which shortcuts are allowed. The browser computes personal activity cards locally. Auto can pass an indirect workout request to the existing preview flow. Chat skips tool selection and stays text-only.

When testing coaching, use disposable owner and family sessions. Check a multi-turn conversation about motivation, a request for advice without editing, a question about the selected routine, an explicit workout request, a non-fitness question and an owner-only task. Check the text, attached controls and whether a preview actually appeared. A correct tool label alone does not establish a useful reply.

### Evaluating conversations

On Windows, run `python tests/evaluate_coach.py gemma3:4b` in the build environment for an optional live check. It starts the restricted local worker and uses synthetic data with no account database. It checks unexpected actions and prints replies for human review. Vary wording, include topic changes and follow-ups, and hold back some prompts from tuning. Look for inappropriate assumptions, factual errors and irrelevant tool suggestions. A clean run does not guarantee correct answers.

Auto selects general, training or app context. The general and app paths omit the structured workout log from the answer prompt. The current conversation and enabled companion memory can still contain fitness information. A user can always switch to Chat for a plain reply or Workout for a preview.

### Comparing local models

On Windows with an NVIDIA GPU, close Momentum, leave other GPU applications idle and run one installed model at a time in the build environment. The optional report path must be new.

~~~powershell
python tests/benchmark_coach.py gemma3:4b "$env:TEMP/gemma-run.json"
python tests/benchmark_coach.py qwen3:4b-instruct "$env:TEMP/qwen-run.json"
python tests/benchmark_coach.py qwen3.5:4b "$env:TEMP/qwen35-run.json"
~~~

The test uses a restricted worker and synthetic conversations, roles, workout and menu. It scores the app action on 20 turns. A preview match means the planner was requested. Check the actual workout separately in a browser. Read the transcripts for wrong assumptions, invented UI, continuity and confusing scheduled work with completed work. Keep a separate set of previously unseen questions. A rerun on examples used to adjust prompts is a regression check.

The startup timer includes launching the worker and a short warmup. The median covers full responses on the 15 expected conversational turns, including role checks. GPU memory is a sampled change from the whole device's baseline via nvidia-smi. Other applications can affect it. Ollama's [loaded model estimate](https://docs.ollama.com/api/ps) is recorded separately. RAM sums sampled process working sets in the Windows job and may count shared pages more than once. CPU is average job time across all logical processors, including startup. Repeat before comparing small differences. First loads can be slower.

Design references include [evaluating outcomes and transcripts](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents), [selecting relevant context](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) and [Ollama thinking controls](https://docs.ollama.com/capabilities/thinking).

#### Example comparison on a 16 GB RTX 4060 Ti and 32 GB system RAM

These are single reruns on Windows with a warm disk cache, 8192 tokens of context and one model loaded at a time. The app build overlapped part of testing. Timing varies by machine and background load.

| Local model | Expected action | Startup | Median reply | Peak GPU delta | Peak worker working set | Average CPU |
| --- | --- | --- | --- | --- | --- | --- |
| Gemma 3 4B | 16/20 | 7.04 s | 1.33 s | 4015 MiB | 1811 MiB | 15.5% |
| Qwen3 4B Instruct | 18/20 | 5.96 s | 1.00 s | 3823 MiB | 1171 MiB | 9.5% |
| Qwen3.5 4B | 20/20 | 7.13 s | 1.30 s | 4031 MiB | 1764 MiB | 15.2% |

Initial action counts before revising context selection were 17, 18 and 19 respectively. The best rerun still included a vague answer to a family permissions question. An additional set of 10 unseen questions on Qwen3.5 during development produced 9 expected actions, missing a request about customizing the cat. Check the first reply after installation separately. One Qwen3.5 run took 16 seconds to load and nearly 10 seconds to answer the first question. No inference subscription is needed. Download size and local electricity use still matter.

After that comparison, the answer prompt gained the authenticated role and a compact index of visible screens for general conversation. The final Qwen3.5 rerun matched 20/20 actions with a 1.45 s median, 7.16 s startup, 4025 MiB peak GPU delta, 1709 MiB peak working set and 15.4% average CPU. The family role question was answered correctly. An easier-workout request got a questionable suggestion to shorten rest periods. The score measures routing only. Model suggestions still require judgment. In a browser retest the app described the cat settings in text without attaching the shortcut.

### Clarification drills

Run `python tests/conversation_drills.py qwen3.5:4b` or `python tests/conversation_drills.py gemma3:4b` from the patched environment, one model at a time. This uses 81 synthetic messages in 57 conversations. It has no production account or database. Use an idle Windows desktop, and keep test transcripts out of Git.

The first message of a chat can include an unresolved English reference such as “can we change that?” For short candidates (up to ten words), the local model extracts a topic from only the current message. A missing or unsupported topic prompts a single question before any workout or screen is offered. A clear follow-up uses the conversation history. Longer or less obvious ambiguities depend on normal conversational judgment. No extra service is started.

The drill marks cases for review when the wrong kind of workout action is offered, a member receives a restricted shortcut, or the narrow clarification checks fail. Read the text even when nothing is flagged. Check facts, tone, screen relevance, and the difference between scheduled and logged sets. Rotate previously unseen messages into future tests to avoid fitting the examples.

### Browser comparison on December 30, 2026

On the same PC, Chrome at 360 × 780 used a temporary owner session and the restricted local worker. Two paired runs tested Gemma 3 4B then Qwen3.5 4B, reversing the order in the second run. The first used the default day and 19 messages, the second a synthetic logged day and 20 messages. The second run used finer browser polling for both models. Small timing differences are within polling noise.

| Across 39 messages per model | Gemma 3 4B | Qwen3.5 4B |
| --- | --- | --- |
| Workout previews produced | 10/15 | 13/15 |
| Auto previews meeting checked requirements | 3/11 | 6/11 |
| Workout mode previews meeting checked requirements | 4/4 | 4/4 |
| Warm median browser chat | 1.89 s | 1.93 s |
| Median workout request, including misses | 2.97 s | 2.99 s |
| Peak change in device VRAM | 4179 MiB | 4189 MiB |
| Peak worker working set | 2307 MiB | 2111 MiB |
| Mean worker CPU | 13.2% | 13.4% |
| Estimated whole GPU energy | 2.33 Wh | 2.39 Wh |

A match required a nonempty preview, allowed equipment, no jumping, requested movements where specified, and three days when requested. Neither model correctly handled “Put together my next three training days please” in these tests. Both left the saved day unchanged. Qwen correctly counted two sets of eight remaining chair squats. Gemma reported two squats. Neither provided a useful cactus name on request.

GPU energy integrates sampled board power during the two runs and includes other desktop activity. It excludes the rest of the PC and the idle timeout. Worker working sets can include shared memory. These are small, repeated samples of the app on one device. They support a default preference for Qwen3.5 4B with Gemma 3 4B as fallback. Keep each user's installed selection when refreshing.

### Follow-up check after Coach verification changes

A separate Chrome run with Qwen3.5 4B used a temporary account and 13 messages. The app calculated 16 remaining chair squats, distinguished a missing log from a default routine, returned three editable training dates across New Year and protected the already started day. It also returned both requested movements in a single-day preview. One response was replaced by a log-based answer during fatigue advice. No preview changed the saved days.

The nine AI requests had a 1.77 s median and a 9.36 s first request. Worker CPU averaged 16% across requests, and the highest response-time working set sample was 2,215 MiB. Ollama reported 3,226 MiB of model VRAM. This is one local run, not an accuracy guarantee. The dashboard was tested at 360 and 1280 CSS pixels in Chrome.

## Private release checks

Before each release and after dependency changes, run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\ops\check.ps1 -Audit` from the repository root after building. Connect the configured backup drive first. Use a separate trusted pip-audit installation on PATH or supply its full executable path with `-Auditor`. Run without `-Audit` for offline development checks.

The audit runs the regression suite, checks the lockfile and installed build packages against advisory data, checks native libraries in both executables, then rebuilds every retained encrypted backup in temporary storage. Dependency lookups use the network and disclose package identifiers. The recovery drill uses the local recovery key and leaves the live database alone. A missing drive or an empty backup folder fails the check. No scheduled job is installed.

Dashboard CPU is worker job CPU time divided by elapsed time and logical processor count. RAM sums process working sets at response time, which can double-count shared pages. Measurements exclude GPU memory. Request duration runs from fetch to receipt of the response headers. HTTP and network errors count as failures. Content checks have a separate counter. Only the desktop owner receives worker headers.

## Neko icons

Run `node ops/build-icons.js` with Chrome and playwright-core available to regenerate the 192 and 512 pixel web app images and multi-size Windows ICO from web/buddy.svg. Rebuild the desktop executable after changing the icon. The client tests check that the default customizable cat and the SVG match.

## Isolated Cloud cutover check

From the public checkout install the pinned Python dependencies and run `npm ci --prefix cloud --ignore-scripts`. Use Node 22 with node:sqlite and a Python interpreter with the locked dependencies. Set TEST_PYTHON to the full interpreter path if needed. Run `node tests/recovery.mjs`. This uses synthetic account sessions and local temporary databases. No hosted access is needed. See [test scope](reliability-review.md).
