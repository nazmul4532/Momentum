# Momentum public staging

**Local planning branch. No public build is approved.** The inherited Windows application still targets the Personal environment. Do not run its launcher, installer, backup utilities or desktop server in this checkout. Do not serve the web directory. The repository contains shared source, including private-edition code. A guest build will need its own entry point.

Read [the beta plan](docs/public-deployment.md) first. The origin is a local repository. To bring in a tested shared change, fetch the Personal main branch with `git fetch origin main`, inspect the commit and use `git cherry-pick -x <commit>`. Run tests against temporary data. Stage changes locally on public-staging.

Run `python ops/check_guest.py --self-test` to test the file guard. A normal `python ops/check_guest.py` must fail until a dedicated flat guest-build directory exists and every file has an individually reviewed SHA-256 entry in guest-inventory.json. Review source, runtime network requests, data handling, headers and licenses independently. The guard checks file identity only. It cannot establish that a file is safe. There is no upload step.

---

# Momentum

A Windows fitness companion with guided workouts, habits, goals, a private journal, family accounts and optional local AI with user-approved memory. Android installation uses private Tailscale HTTPS. The PC hosts the app. Family members can also use their own phones over Tailscale.

**New owner?** Open `Momentum.exe` on the PC and select **Create owner account**. Your first account is also your personal workout profile. [Follow the first-run guide](docs/getting-started.md).

**Replacing a PC?** [Restore the family database first](docs/recovery.md). Creating an empty account can complicate recovery.

## Find a guide

This checkout is Momentum Personal. See [Coach reports and the owner pause switch](docs/user-guide.md#personal-reports) or the [public beta plan](docs/public-deployment.md).

| I want to… | Start here |
| --- | --- |
| Create the owner account and confirm my first backup | [Getting started](docs/getting-started.md) |
| Sign in, invite family, link Google or connect a phone | [Accounts and phones](docs/accounts-and-phones.md) |
| Plan a workout, use Gemma, customize your cat or write a journal | [Daily use](docs/user-guide.md) |
| Find the database, understand the schedule or check a backup | [Backup policy and locations](docs/backups.md) |
| Recover a lost PC or inspect an older snapshot | [Recovery procedure](docs/recovery.md) |
| Build from source or run tests | [Development](docs/development.md) |
| See planned improvements and priorities | [To-do list](docs/roadmap.md) |
| Understand privacy and security limitations | [Security](SECURITY.md) |

## Where everything lives

- **Source** — [github.com/nazmul4532/Momentum](https://github.com/nazmul4532/Momentum). A fresh clone requires a Windows build. Git excludes the executable, family data, keys and backups.
- **Live database** — `%LOCALAPPDATA%\Momentum\family.sqlite3` under the host Windows account.
- **Backups** — with the Windows task installed, normal desktop exit checks for changes and keeps up to **three** encrypted snapshots in `G:\Momentum\Backups`. The app does not run a periodic backup timer.
- **Recovery** — use the matching `Recovery-Key.txt` with the backup utility. Keep key contents out of Git, screenshots and support messages. The offline kit's `RESTORE.txt` explains where to look.
