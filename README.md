# Momentum Cloud

[Open the hosted beta](https://momentum.nazlab.workers.dev/) · [Cloud build and operations](cloud/README.md)

Use the top-right account menu for Profile and Cloud account. Choose **Sync my progress** for encrypted cloud saves, or **Use this tab only** for a temporary session. The Journal opens from the main navigation. Fitness exports exclude journal entries.

## Standalone guest prototype

The guest build is separate from Personal and has no account store, AI endpoint, background sync or private network connection. All workout state resets on reload. Use the preview only on this machine.

For a quick inspection open the generated guest-build/index.html in Chrome. The static-only wrangler.staging.jsonc configuration points to guest-build with public and preview routes disabled. It has no bindings to databases, credentials or workers. It has not been deployed.

1. From this checkout run `python ops/build_guest.py` and `python ops/check_guest.py`.
2. Run `python ops/preview_guest.py`. Open [the local demo](http://127.0.0.1:8799/) and stop it with Ctrl+C.
3. Test all three sessions, timer controls, the equipment filters and search. Confirm browser storage stays empty and all requests are restricted to the five guest files on loopback.

The shared illustration library comes from reviewed Personal sources. To bring over a tested change, run `git fetch origin main` and inspect the diff before `git cherry-pick -x <commit>`. Review the resulting files individually before updating the SHA-256 inventory. Run `python ops/check_guest.py --self-test`. An inventory match only checks file identity. It cannot establish safety or release approval.

Never serve the repository root, run the inherited Windows launcher from this checkout or publish the Personal backend. The separate Worker runs the shared training UI. Review [the public deployment plan](docs/public-deployment.md) before any release.

---

# Momentum

A Windows fitness companion with guided workouts, habits, goals, a private journal, family accounts and optional local AI with user-approved memory. Android installation uses private Tailscale HTTPS. The PC hosts the app. Family members can also use their own phones over Tailscale.

**New owner?** Open `Momentum.exe` on the PC and select **Create owner account**. Your first account is also your personal workout profile. [Follow the first-run guide](docs/getting-started.md).

**Replacing a PC?** [Restore the family database first](docs/recovery.md). Creating an empty account can complicate recovery.

## Find a guide

The notes below describe the inherited Personal sources. See [Coach reports and the owner pause switch](docs/user-guide.md#personal-reports) or the [public beta plan](docs/public-deployment.md).

| I want to… | Start here |
| --- | --- |
| Create the owner account and confirm my first backup | [Getting started](docs/getting-started.md) |
| Sign in, invite family, link Google or connect a phone | [Accounts and phones](docs/accounts-and-phones.md) |
| Plan a workout, use Coach, customize your cat or write a journal | [Daily use](docs/user-guide.md) |
| Find the database, understand the schedule or check a backup | [Backup policy and locations](docs/backups.md) |
| Recover a lost PC or inspect an older snapshot | [Recovery procedure](docs/recovery.md) |
| Build from source or run tests | [Development](docs/development.md) |
| See planned improvements and priorities | [To-do list](docs/roadmap.md) |
| Understand privacy and security limitations | [Security](SECURITY.md) |

## Where everything lives

- **Source** · [github.com/nazmul4532/Momentum](https://github.com/nazmul4532/Momentum). A fresh clone requires a Windows build. Git excludes the executable, family data, keys and backups.
- **Live database** · `%LOCALAPPDATA%\Momentum\family.sqlite3` under the host Windows account.
- **Backups** · with the Windows task installed, normal desktop exit checks for changes and keeps up to **three** encrypted snapshots in `G:\Momentum\Backups`. The app does not run a periodic backup timer.
- **Recovery** · use the matching `Recovery-Key.txt` with the backup utility. Keep key contents out of Git, screenshots and support messages. The offline kit's `RESTORE.txt` explains where to look.
