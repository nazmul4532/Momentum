# Momentum Cloud

[Open Momentum](https://momentum.nazlab.workers.dev/) · [Compare editions](docs/editions.md) · [Hosting and recovery](docs/public-deployment.md) · [Operator guide](cloud/README.md)

Momentum Cloud is the hosted fitness companion. It runs in your browser on a phone or desktop, even when the Personal PC is off. This is the `public-staging` branch. For Windows and private family access, visit [Momentum Personal](https://github.com/nazmul4532/Momentum/tree/main).

## Start and keep your progress

1. Sign in with Google. New users review the terms and select Create account. Returning users go straight to the app.
2. Choose **Sync my progress** to keep workouts, weight, habits, settings, saved memories and journal entries across devices. **Use this tab only** clears temporary work on reload. You can enable sync from the banner before leaving.
3. Open **Today** and choose **Begin workout**. After finishing, select **Save note** for any workout note. Journal entries autosave separately.
4. Check **Cloud account** in the top-right menu for **Synced** before switching devices. Use the same Google account on the other device. Work on one device at a time.

Even with the same email, your Personal history stays on the PC. Cloud uses its own encrypted D1 records. Fitness JSON exports exclude journals. Read [what survives a reload and how to handle a conflict](docs/editions.md#what-survives-in-cloud).

## Service overview

Cloudflare Workers handles Google sign-in, the shared training interface and account checks. Workers AI powers optional Gemma 4 coaching. The built-in planner is available without AI. [GPU fallback](docs/public-deployment.md#gpu-fallback) is controlled by the Cloud administrator. Members can opt in if the administrator selects All members. D1 rolling recovery is supplemented by [daily encrypted snapshots](docs/recovery.md#cloud-archives).

- [Priorities and to-do list](docs/roadmap.md) covers recovery, privacy, Android testing and releases.
- [Daily use](docs/user-guide.md) covers the shared workout, companion and journal features. Windows-only sections apply to Personal.
- [How Cloud is hosted](docs/public-deployment.md) traces requests, sync, AI limits and recovery.
- [Build, test and administer the Worker](cloud/README.md) describes deployment configuration and operational checks.

<details>
<summary>Developer reference for the historical guest prototype</summary>

## Standalone guest prototype

The guest build is separate from Personal and has no account store, AI endpoint, background sync or private network connection. All workout state resets on reload. Use the preview only on this machine.

For a quick inspection open the generated guest-build/index.html in Chrome. The static-only wrangler.staging.jsonc configuration points to guest-build with public and preview routes disabled. It has no bindings to databases, credentials or workers. It has not been deployed.

1. From this checkout run `python ops/build_guest.py` and `python ops/check_guest.py`.
2. Run `python ops/preview_guest.py`. Open [the local demo](http://127.0.0.1:8799/) and stop it with Ctrl+C.
3. Test all three sessions, timer controls, the equipment filters and search. Confirm browser storage stays empty and all requests are restricted to the five guest files on loopback.

The shared illustration library comes from reviewed Personal sources. To bring over a tested change, run `git fetch origin main` and inspect the diff before `git cherry-pick -x <commit>`. Review the resulting files individually before updating the SHA-256 inventory. Run `python ops/check_guest.py --self-test`. An inventory match only checks file identity. It cannot establish safety or release approval.

Never serve the repository root, run the inherited Windows launcher from this checkout or publish the Personal backend. The separate Worker runs the shared training UI. Review [the public deployment plan](docs/public-deployment.md) before any release.

</details>
