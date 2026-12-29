# Personal or Cloud?

[Home](../README.md) · [Open Cloud](https://momentum.nazlab.workers.dev/) · [Cloud hosting](public-deployment.md)

**Choose one edition for a continuous training history.** To continue a Windows workout on your phone, open the private address from Personal. To train independently of your PC, use Cloud on both devices with the same Google account and sync enabled. A Google login in both editions creates no link between their data.

| Feature | Personal | Cloud beta |
| --- | --- | --- |
| Where it runs | Windows app and private phone connection | Browser on the public HTTPS site |
| Availability | Host PC awake with Momentum running | Independent of the PC, needs internet and Cloud services |
| Sign-in | Local password, optional Google and phone pairing | Google, automatic registration, eight-hour session |
| Administration | Owner manages family access, phones and managed local AI | Separately configured admin can disable, restore access or delete accounts |
| Saved progress | SQLite on the host PC | Optional encrypted records in Cloudflare D1 |
| Coach | Local Ollama when enabled, owner pause switch | Workers AI with Gemma 4 and daily limits, optional [GPU fallback](public-deployment.md#gpu-fallback) |
| Recovery | Up to three managed encrypted snapshots on normal desktop exit | D1 Time Travel, [daily encrypted snapshots](recovery.md#cloud-archives) |
| Source | [main](https://github.com/nazmul4532/Momentum/tree/main) | [public-staging](https://github.com/nazmul4532/Momentum/tree/public-staging) |

Both share the workout player, illustrated library, planner, music, companion, badges, weight and habit tracking, journal and workout notes. The built-in planner works without AI. Phone installation does not change where the data lives.

## What survives in Cloud?

| Item | With sync enabled | With tab-only use |
| --- | --- | --- |
| Saved plans, logged exercises, times, loads and notes | Restored on sign-in | Lost on reload or closing the tab |
| Weight, habits, goals, profile, companion and saved memories | Restored on sign-in | Lost with the tab |
| Journal entries | Saved separately by date with up to five previous versions | Temporary, including version history |
| Chat transcript, unsaved workout note drafts and a running timer | Do not rely on these resuming | Temporary |
| Google-linked Cloud account, session and usage counters | Handled by the service | Still handled by the service |

Signing out, clearing browser data or installing an update does not normally remove confirmed Cloud saves. Sign back in with the same Google identity. There is no scheduled expiry for saved fitness or journal records. Deletion, reset, failed writes and loss of the database or matching key can still cause loss.

## Before switching devices

1. For a new Cloud account, choose **Sync my progress**. If you chose **Use this tab only**, select **Sync my progress** in the banner before leaving. This transfers current fitness state and saved journal pages. If another device already created a Cloud save, preserve the temporary work before reloading.
2. Select **Save note** for workout notes. Journal edits autosave separately. Wait for each save to finish. In the top-right menu, **Cloud account** shows the fitness sync status. Check for **Synced**.
3. Open the same edition and account on your other device. Refresh a previously open tab after confirming it has no unsaved changes. Avoid editing on both devices simultaneously.
4. If a save fails or conflicts, keep the tab open. Copy pending text somewhere safe and export fitness data before reloading. Compare the latest saved version and reapply missing changes. Changes are not merged automatically.

## Keep a personal copy

In **Profile → Your data → Export JSON backup**, the fitness export includes saved memories and workout notes in plain text. Store it securely. It excludes journal entries, account credentials and sessions. Copy important journal text separately. Treat imports as replacements and export the destination first. A file transfer does not establish ongoing sync.

[Personal backup schedule](backups.md) · [Personal recovery](recovery.md) · [Cloud recovery and limits](public-deployment.md#recovery)
