# Momentum — your local home fitness dashboard

Momentum is a local fitness app for building activity and strength at home with dumbbells, a treadmill and a stationary bike. It includes a starter plan, an activity journal, editable daily targets and an optional free local AI coach.

## First launch and family accounts

1. On the PC, open **Momentum.exe** from your desktop shortcut. The first person to set up the app locally becomes the owner. Do this before giving other people access to your Windows session. Choose a username and a unique passphrase of at least 15 characters. Save it in a password manager. There is no email reset service.
2. If this browser has your earlier fitness records, sign in as owner and accept the import prompt. The old record is removed only after saving to the PC. Older records in other browser profiles can be moved with a JSON backup. Declining import leaves the old browser record in place.
3. The owner is the family administrator and uses the same account for workouts. After Google setup, a family member can choose **Join with Google** on the PC, pick a username and sign in with Google. Under **Account → Family access**, check the displayed reference with the person before approving. A request expires after 48 hours. The member can then use **Continue with Google** on the PC and **Connect my phone** for a two-minute phone code. For a password-based account, open **Account → Family access → Use an invitation code instead → Create invite**. Give one person that code privately. Each code works once for 24 hours. Members use **Have an invitation? Join here** to choose their own credentials. Use **Cancel pending invites** to revoke outstanding codes. **Disable access** signs a member out and keeps their records for possible restoration. Only the owner on the PC can manage members or phone access.
4. Sign out when switching users. Sessions expire after 12 hours or a server restart. Changing your password signs out all your sessions. Sign-in is rate limited. Personal progress, coach context, weight history, plans, XP, and Miso are account-specific. Chat messages last for the current page. Music is session-only. Sign out on all devices is available under Account.

## Windows desktop app

Double-click **Momentum.exe** or the Momentum shortcut on the desktop. The Windows x64 executable includes the dashboard and Python runtime. It opens a dedicated Chrome window, with Edge as a fallback. The browser uses its usual profile and the same local address as the original site. If you use multiple profiles, check that the expected history appears before recording your next workout.

- Close the app window or choose **Exit app** to end the local server and its AI processes. Closing a separate browser tab only closes that tab. Launching again while the window is open brings it forward.
- **AI on** means the coach is enabled. The desktop app reads the model list from the local Ollama library without starting inference. It starts a private Ollama server on demand and stops it 90 seconds after the last reply, on exit, or when the desktop owner switches to offline mode with no active requests. This does not close an Ollama instance started by another application.
- **Begin workout** previews your exercises. Choose a five-minute warm-up or start directly if already warm. A planned opening walk, march or cycle of at least five minutes doubles as your warm-up. After the last set, follow the optional five-minute cooldown. See [American Heart Association warm-up and cooldown guidance](https://www.heart.org/en/healthy-living/fitness/fitness-basics/warm-up-cool-down).
- **During training** timed holds, cardio and intervals count down. Jumping jacks default to 50 seconds. Count reps yourself and tap Complete exercise or Finish set. Both modes log time. Pause or use Save & end before leaving. Resume restores saved interval progress. The timer chime has its own switch. Keep the workout visible and media volume audible for cues. Screen wake lock depends on browser support and connection security.
- **After training** rate the day, set an optional ongoing preference and preview the next available training day. Free text goes to Coach when you ask for a preview. Training memory uses the last 28 days of workout data, including ratings, completed doses and dumbbell loads. Private diary entries and scale readings stay out of this context. Offline previews use simpler rules. Apply a preview only after checking it.
- **Profile → Customize** stores equipment, favorite focus, jumping preference, System/Light/Dark appearance, music and chime volumes, rest duration, reduced motion and screen wake preference with your account. On first sign-in you can set training preferences or skip. Existing accounts see this once after upgrading. Cancel discards previews. Set either volume to zero to silence it.
- **Coach** uses your training choices in new workouts and weekly plans. If it detects a different equipment, focus or jumping request, choose the selected date only, review changes through the end of the following two weeks, or make the change your default when you apply. The review protects future saved edits and logged workouts. New defaults affect starter routines and new plans. They leave existing saved plans in place. Check the proposal before applying, especially for complex requests.
- **Dark mode** or **Light mode** remembers your selection. Tap any weekday button to view that date. The calendar button opens a date picker for other weeks. Choose Go to date or Today. The weekly picker shows completed sessions with checkmarks.
- To move your history, use **Profile → Export JSON backup**. Copy Momentum.exe and that backup to the other Windows PC, launch the app and use **Profile → Import backup**. Import replaces data in the destination profile after confirmation. Keep personal backups private.
- The offline coach works without Ollama. For AI on another Windows PC install Ollama, run `ollama pull gemma3:4b` once, refresh models in Profile and select Local AI. The AI weights are separate from the app.
- The desktop executable is built locally and unsigned. See the [build instructions](../README.md) and [backup policy](recovery.md).
- On the original PC the installer’s Ollama startup shortcut was moved to `%LOCALAPPDATA%\Momentum\Ollama.lnk`. To restore automatic startup, copy that shortcut back into `shell:startup`.

## Miso, progress and music

- **Tap the cat** or the XP bar to visit Miso. Tap again in the buddy panel to pet the cat, or enter a new name. One finished workout day earns 25 XP and a recovery check-in earns 10 XP. A level takes 100 XP. Evolutions appear at levels 2, 4 and 7. The 24 badges and XP follow your records, including existing days. Future entries only count on their date. Changing a record can change the awards.
- **Progress → Weight log** saves one optional body weight per day in kg. Choose a date to correct an entry, or open the entry list to remove one. The trend shows up to 14 measurements. Body weight earns no XP. It is included in workout backups and paired phone sync.
- **Today → How did this session feel?** appears after you log an exercise or timed activity. Rate a day Easy, Steady or Hard. Coach memory uses the most recent 28 days through the selected date or today, whichever comes first. The model receives a summary with recent exercise IDs, minutes, effort and recorded dumbbell loads. The app does not automatically include your journal text, playlist or body weight. You can see the summary in Coach. A Hard rating on the latest rated session or two of the past three ratings eases the next weekly plan. Equipment preferences still apply.
- **Exercise library** opens with six beginner ideas. Browse 120 illustrated movements including 60 freehand exercises and 42 dumbbell options. Choose **Push-ups** to explore 12 variations, with six marked Beginner. Try the short-range wall push-up or tabletop version before deeper variations. See [Mayo Clinic’s modified push-up guide](https://www.mayoclinic.org/healthy-lifestyle/fitness/multimedia/modified-pushup/vid-20084674). Open **Weight options** to compare 12 movement families with and without weights. Use **Edit routine → Swap variation** before starting an exercise. Sets and reps stay in place. Choose a suitable load and adjust reps before saving. Select All to explore 12 more at a time. Pick a focus such as Leg day or Core and refine it by equipment. Search for V-raise for shoulders or V-up for abs. Use Play movement in the guide or during a session for up to three demonstration cycles. The 92 available motion previews are schematic and show one representative side. Follow the written cues for alternating sides. Holds use a still pose. Side planks pause before the second side. See [ACE on V-raises](https://www.acefitness.org/resources/everyone/exercise-library/370/v-raise/) and [bodyweight training](https://www.acefitness.org/resources/everyone/blog/7855/a-guide-to-at-home-workouts-for-beginners/). Filter by equipment, level and movement pattern, or search by muscle. Open a card for setup, movement, form checks and alternatives. In AI mode, **Ask coach to include this** drafts a request for the selected day. The offline PDF is Momentum-Exercise-Atlas.pdf. The original schematic drawings illustrate key positions and cannot assess technique. The catalogue focuses on home equipment. See [ACE](https://www.acefitness.org/resources/everyone/exercise-library/), [NHS](https://www.nhs.uk/live-well/exercise/strength-exercises/) and [ACSM](https://acsm.org/resistance-training-guidelines-update-2026/) for training references. The app renders illustrated poses for supported movements, including three-frame slow and paused strength variations. Ask the coach for a slow bodyweight squat to try one. Unrecognized exercise IDs are rejected.
- **Music → Add Paw Power** queues a seamless 32-second instrumental loop. It repeats until you pause or switch tracks. Press Play when ready. Use Mute or Unmute in the player or during your workout. Pause Momentum before using an outside music app to avoid competition for audio playback. Momentum never starts music automatically.
- **Music → Add songs** uses audio files you choose. Open the panel to play, seek, shuffle or remove tracks. Playback continues while you train. The queue loops and lasts until reload or sign-out. Existing browser copies from older releases are not erased. After importing any legacy journal, clear old site data in your browser to remove them.

## Optional Google sign-in on the Windows host

1. Create your local owner account. Members can request approval through Google or choose a local account with an invitation and password. A Google account alone cannot create an account or access a journal.
2. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), set up your app's branding and audience. If using External in testing, add family accounts as test users. Create a **Web application** OAuth client. Add the exact authorized redirect URI `http://127.0.0.1:8765/` with the trailing slash. Download the client JSON and protect it like a password. Never paste it in chat.
3. In the desktop app choose **Account → Set up Google sign-in**. Select the JSON file and confirm your Momentum password. Keep the downloaded file in secure storage. Only the owner can initialize the client. Existing password users sign in locally to their own Momentum account and choose **Account → Link Google** once. Confirm your password and select your own Google account. On shared PCs use separate browser profiles and sign out of Google as well as Momentum.
4. Next time use **Continue with Google** on the PC. Keep your local password for recovery if you have one. To enable both methods after joining through Google, sign in with Google on the PC and open **Account → Add a Momentum password** within five minutes. Pick a unique password, separate from Google. Saving it signs you out on all devices. Sign back in with either method on the PC, or use your Momentum password on the phone. Unlinking under Account signs you out everywhere. Google sign-in needs internet access. It uses [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), authorization code with PKCE, state and nonce. Only the openid scope is requested. Momentum retains a digest of Google's subject ID and discards provider tokens. No workout information is sent to Google.
5. For mobile use, enable **Phone access** on the PC. Open the QR address in Chrome or Safari on the same permitted Tailscale network. Choose **Account → Connect my phone → Create phone code** on the signed-in PC. Choose **Use a phone code** on your phone and enter it within two minutes. Keep the code private. It grants access to that person's journal once and expires when the generating session ends. Password users can also sign in with their own Momentum password. The PC must stay awake with Momentum running. Save the workout before switching devices. Live timers run only on the device that started them.

The dashboard highlights the closest milestone. Open Miso to see all 24 badges. Three workout days in a rolling week and eight in a rolling month count even if you take a break afterward. No new database records are needed for achievements.

## Private daily journal

Choose **Journal** on the sidebar or bottom navigation to open today’s page. Write freely or tap the circular arrow for another optional prompt. Use the date selector or Saved days to revisit entries. Each account has one entry per day, up to 20,000 characters. Saving starts after a short pause. Wait for **Saved on PC** before closing the browser or changing devices. Reopen a day to see changes from another device. If an edit conflicts, copy your draft somewhere private before discarding it and reopening the saved page.

Personal writing is stored separately from workout notes in the host’s SQLite database, with Windows protection on the Windows host. Your coach, workout planner, XP system, fitness exports and fitness resets do not receive this writing. Delete individual entries inside Journal. There is no undo. Fitness exports cannot restore these entries. Protect the Windows login and sign out of Momentum on shared devices.

## Your first week

A starter plan is available on every date. Select **Plan my week** to choose a week, rough session length, one to three strength days and an equipment preference. With AI enabled, Gemma picks from validated routines using the preceding week and your coach memory. The offline planner can also build the week. Choose Freehand, Dumbbells, Leg day, Arm workout or Core to prioritize a focus on strength days. Review the seven days and select **Use this week** to populate unlogged days. Past dates, logged days and manual edits are preserved. Later weeks use the starter schedule until you generate another week.

Select any exercise picture for its setup, movement, muscles and cue. The illustrations are simplified references. The [ACE exercise library](https://www.acefitness.org/resources/everyone/exercise-library/) and [Mayo Clinic technique guide](https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/weight-training/art-20045842) offer additional guidance.

## Ask for a change

In **Coach**, choose a date and ask for an adjustment, for example “I only have 12 minutes today. Can we do easy cycling?” Check the suggestion and choose **Apply this day only** or **Review coming weeks**. The review considers the old routine, your request, the proposed routine, current history and existing plans through Sunday two weeks after the selected week. It excludes later saved edits and logged days and checks strength-day spacing. Expand any changed day to compare it. No change is made until you apply it. Replacing the selected day resets its exercise checkmarks and dumbbell entries but keeps notes and session time. Offline rules are used if AI is off or unavailable. There is no background replanning.

## Android and iPhone

1. Keep the desktop app open on an awake PC connected to the pinned personal tailnet. Connect your Android phone using [Tailscale for Android](https://tailscale.com/docs/install/android). On iPhone use the Tailscale app and Safari.
2. In the desktop owner account, select **Phone access → Enable Tailscale access**. Scan the QR with the phone camera or enter the displayed address in Chrome. The QR opens the sign-in page and has no credentials. Sign into your own Momentum account. Bookmark the address for future use.
3. To keep the PC serving phones without leaving your data visible, choose **Account → Sign out & minimize**. This works until the PC sleeps, the network disconnects, or the app closes. AI starts on demand and unloads after 90 idle seconds. Enabling phone access alone does not start the model.
4. Use **Stop phone access** or close the desktop app to revoke remote sessions. Phone access starts off on every launch. The listener is bound only to the verified Tailscale IPv4 address on TCP 8766. Desktop access is on loopback TCP 8765. The app closes phone access if it detects the pinned tailnet has changed. The pin is stored at `%LOCALAPPDATA%\Momentum\tailnet-id`.
5. A Momentum invite grants no network permissions. Family members should use their own Tailscale identities. Only grant intended devices access to the PC on TCP 8766. Check [Tailscale sharing and network policy](https://tailscale.com/docs/features/sharing) before granting access. Do not forward ports, enable public tunnels or share the PC's Windows password. The local web address uses HTTP over the Tailscale tunnel. If it times out, check the active tailnet and firewall rules for that interface.

## Storage and privacy

The server stores account records in `%LOCALAPPDATA%\Momentum\family.sqlite3` on the host PC. Passwords are salted and hashed with PBKDF2-HMAC-SHA256. On Windows new journal writes and the Google client credentials use [Windows DPAPI](https://learn.microsoft.com/en-us/windows/win32/api/dpapi/nf-dpapi-cryptprotectdata) tied to the host Windows login. Usernames, salted verifiers, revisions, invitation hashes and account mappings remain in SQLite. Anyone controlling your Windows session can access protected records. Old database copies, legacy records before their next save, non-Windows journals and JSON exports are unencrypted. Use a protected Windows account and disk encryption. Older phone or browser copies from the previous version are not remotely erased. Clear site data on devices you no longer use after backing up anything needed. AI runs locally and receives a fresh prompt with the signed-in member’s workout context. The model process is shared. It is not retrained on family journals.

## Optional browser version on Windows

The scripts below run the original browser server. Closing that browser tab does not stop the server. Use only one launcher at a time as both use port 8765.
1. Install a patched Python 3.14 release (at least 3.14.11) from https://www.python.org/downloads/ if you do not have it. During installation, enable the Python launcher or Add Python to PATH.
2. Extract this ZIP into a regular folder (do not run files directly from the ZIP).
3. Double-click `start-windows.bat`. Your browser opens http://127.0.0.1:8765. Keep the terminal window open while using the app.
4. If the launcher fails, open PowerShell in the extracted folder and run `py -3 -m backend.server` (or `python -m backend.server`).
5. To stop it, press Ctrl+C or close the terminal. Run it again whenever you want.

On macOS or Linux, Windows data protection is unavailable. Use synthetic data for development. Open Terminal in the folder and run `python3 -m backend.server` (or `sh start-mac-linux.sh`).

The main server binds to loopback. The desktop build includes QR pairing. For phone mode when running from source, install segno in the Python environment. Never forward the app ports to the internet.

## How to use it
- **Today:** view the routine for any calendar day; mark each completed movement, record dumbbell weight per dumbbell, log additional active minutes not already counted, and save a note.
- **Edit routine:** add/remove exercises, change sets/reps or minutes, or restore the starter plan. The initial week repeats (Mon/Wed/Fri strength; Tue/Thu cardio; Sat easy recovery; Sun rest). Dates can be customized individually.
- **Daily goals:** activity minutes and recovery are tracked, while workout completion is calculated from exercise checkmarks. The weekly strength target counts fully completed routines containing strength exercises. Recovery-only mobility is counted as movement. Guided work time counts toward the daily total. Rest time only contributes to session duration.
- **Progress:** seven-day minutes and completed workouts, plus your activity journal. The selected date controls the end of the reporting period.
- **Profile** change name, movement target and weekly strength target. Targets do not automatically increase workouts.
- **Coach:** built-in offline rules work immediately. They handle routine shortening, easier sessions, walking, cycling, bodyweight, rest, and basic questions. The offline coach is not a language model. Suggestions can be applied or dismissed. Applying a suggestion replaces the selected day's plan and resets its exercise completion/weights; additional movement and notes are retained.

## Optional free conversational AI (Ollama)
1. Install the desktop app from https://ollama.com/download.
2. Run in PowerShell/Terminal:
   ```sh
   ollama pull gemma3:1b
   ```
   This is a small local model (about 806 MB download at time of writing). If your PC has enough RAM, `ollama pull gemma3:4b` gives a larger option (about 3.4 GB download). Inference can be slow on CPU-only PCs; memory requirements exceed download size.
3. Keep Ollama running (on Linux, `ollama serve` if necessary).
4. On first launch, Momentum selects `gemma3:4b` automatically if it is installed and Ollama is running. For an existing profile, [enable Gemma 3 and open Coach](http://127.0.0.1:8765/#setup-coach) while the server is running. To choose a different model or use the offline coach, open Profile → Workout companion. Click Check Ollama connection to refresh the list.
5. Open Coach and ask for a change, for example "I only have 15 minutes" or "Can I substitute dumbbells for bodyweight?"
6. Review the proposed routine. Click Apply this day only only if you want it to replace today's plan.

No paid API key or external account is needed for local inference. Momentum sends the selected day's routine and recent coach messages to the local Ollama API on a private loopback port in desktop mode or 127.0.0.1:11434 in browser mode. It excludes model names containing "cloud" and does not call hosted AI endpoints. If the model fails to return structured JSON or an allowed routine, use the offline coach or edit manually. Local models can be wrong; review suggestions before use.

Official documentation: https://docs.ollama.com/quickstart and https://ollama.com/library/gemma3/tags

## Back up your records

Use **Profile → Export JSON backup** for each account. The export includes private workout records and weight entries. It does not contain password hashes, playlists or session keys. Import replaces only the signed-in account’s journal. If using multiple devices, wait for saves before switching. If two devices edit the same revision, the app offers to export the conflicting copy and reload the PC version. A database copy alone cannot restore Windows-protected records under a different Windows login. Use individual exports for migration and protect them.

## Training notes
The default is intentionally conservative: one set per strength exercise at first, a short warm-up and easy cardio. Increase only if recovering well, with controlled technique and a few repetitions left in reserve. Rest between strength sessions. Stop if you feel sharp pain, dizziness or unusual shortness of breath; seek appropriate care for concerning symptoms. This app is not medical advice. It does not set calorie or weight-loss targets. Adjust the starting routine to your health, mobility and prior fitness experience. General technique and beginner guidance: https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/weight-training/art-20045842

## Developer notes
- Python standard-library HTTP server with vanilla HTML, CSS and JavaScript.
- To use another port: `python -m backend.server --port 8767` (new browser storage origin).
- Run logic smoke tests (optional Node.js): `node tests/check-app.js`.
- Run HTTP smoke tests: `python tests/check_server.py` and `python tests/check_ai_bridge.py`.
- Tested in Chrome with local Gemma 3 4B on Windows. The coach suggested a requested 12-minute cycling substitution and the app saved the routine after confirmation. Initial model loading can take longer than follow-up requests.


### Code map

- `desktop.py` owns the app window, idle shutdown and Ollama process group.
- `server.py`, `sharing.py` and `planner.py` handle HTTP, phone pairing and weekly plan constraints.
- `web/training.js` handles stored records and exercise limits. `web/views.js` renders screens. `web/app.js` handles navigation and events.
- `web/guides.js`, `web/session.js`, `web/planner.js`, `web/coach.js`, `web/editor.js` and `web/phone.js` implement the corresponding features.
- Run `python tests/check_training.py` for weekly constraints and tailnet checks. The HTTP account test in `tests/check_server.py` needs segno and briefly uses loopback port 8766. It uses a temporary database.

- `accounts.py`, `web/auth.js` and `web/phone.js` manage identity, sign-in and account-specific saves. `web/replan.js` builds the review of coming weeks.
