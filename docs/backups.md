# Backup policy and locations

[Home](../README.md) · [Restore a backup](recovery.md) · [Security](../SECURITY.md)

**Personal only.** These snapshots exclude hosted accounts and records. See [Cloud recovery](public-deployment.md#recovery) for the separate database and key.

## When a backup runs

**Normal desktop exit is the only automatic trigger.** Closing the Windows app window or selecting **Exit app** requests one check from the Windows task `Momentum - Encrypted backups`. Only committed data is included. Wait for saves to finish, then leave the PC on and G: attached until the task completes.

Opening Momentum, signing in to Windows, minimizing the desktop app and closing a phone tab do not run a backup. There is no recurring timer. A crash or forced shutdown may skip the check. A failed task can retry twice at five-minute intervals.

If G: is absent, Momentum keeps the latest changed state in one encrypted pending file on the PC. A later check can replace that file with newer data. Reconnect the registered disk as G: and close Momentum normally again, or run a manual check. Plugging in the disk alone does not trigger a backup.

## File map

Paste paths starting with `%LOCALAPPDATA%` into File Explorer on the host PC.

| Location | Purpose |
| --- | --- |
| `%LOCALAPPDATA%\Momentum\family.sqlite3` | Live family database under the Windows user running Momentum |
| `%LOCALAPPDATA%\MomentumRecovery\MomentumBackup.exe` | Locally installed utility used by the task |
| `%LOCALAPPDATA%\MomentumRecovery\Recovery-Key.txt` | Active decryption key. Do not edit or replace it |
| `%LOCALAPPDATA%\MomentumRecovery\pending.mmb` | Temporary encrypted state waiting to be published |
| `%LOCALAPPDATA%\MomentumRecovery\status.json` | Result of the last check, with UTC time |
| `G:\Momentum\Backups\*.mmb` | Up to three verified, changed snapshots |
| `G:\Momentum\RESTORE.txt` | Offline recovery instructions and key location for the configured drive |
| `G:\Momentum\Recovery` | Offline app, utility, source archive, documentation and checksums |
| `G:\Momentum\drive-id` and local `MomentumRecovery\drive.json` | Drive registration. Preserve both |

**Key custody matters.** Anyone with the recovery key and an archive can recover the entire family’s data. A key stored on the backup disk makes physical possession of that disk sufficient. Keep the disk secure. The key is never retrieved from GitHub. A new key cannot open an old archive.

## What gets saved

The utility uses SQLite’s online backup API to take a consistent snapshot. It checks database integrity, packages protected records under AES-256-GCM and tests a temporary restore before publishing a new archive. It verifies the written data and authenticates rotation candidates before retiring older copies.

| Included | Excluded |
| --- | --- |
| Accounts, password verifiers, Google links and configured Google client | Active sessions, temporary phone codes, invitations and pending approvals |
| Profile settings, workouts, progress, weight records and private journal entries | Unsaved drafts, selected local playlists, AI model files and Tailscale configuration |

An unchanged database does not consume another slot. Three separate changes can occupy all three slots in one day. A damaged file or interrupted write may leave extra files. Preserve them until you have verified a usable copy.

**Profile → Export JSON backup** creates a separate unencrypted fitness export for the signed-in person. It excludes private diary entries and login credentials. Import replaces that person's fitness data. Use an encrypted family archive for full recovery.

## Check a backup

The owner can open **Profile → Your data** on the PC. For more detail, run these read-only commands in PowerShell.

~~~powershell
$tool = "$env:LOCALAPPDATA\MomentumRecovery\MomentumBackup.exe"
& $tool status
Get-ScheduledTaskInfo -TaskName 'Momentum - Encrypted backups'
Get-ChildItem -LiteralPath 'G:\Momentum\Backups' -Filter '*.mmb' |
    Sort-Object Name -Descending | Select-Object Name,Length,LastWriteTime
~~~

| Result | What to do |
| --- | --- |
| Waiting for the first configured account | [Create the owner](getting-started.md), save and close the app |
| Drive unavailable | Reconnect the registered volume as G: and run the check again |
| Verified backup / Verified unchanged | Confirm the named archive exists. Use the [verification steps](recovery.md) for a restore drill |
| Error or no recent result | Check the task, free space, registered drive, Windows account, clock and key. Preserve previous archives |

A successful task return code can also mean it is waiting. Look for a verified result and the corresponding file. To **request a manual backup**, run the following separately. This can rotate older snapshots.

~~~powershell
& "$env:LOCALAPPDATA\MomentumRecovery\MomentumBackup.exe" run
~~~

## Install on a new Windows host

Skip installation if the task is already present. For an existing backup disk, follow [recovery](recovery.md) first so you retain the matching key and drive registration.

1. [Build both programs](development.md). For a new registration, use a fresh G: destination. Verify its name and serial number.
2. From the project root, run the installer as the Windows user who hosts Momentum. Substitute the verified serial.

~~~powershell
Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='G:'" |
    Select-Object VolumeName,VolumeSerialNumber
.\ops\install-backup.ps1 -ExpectedVolumeSerial 'REPLACE_WITH_VERIFIED_SERIAL'
~~~

The installer registers an on-demand task and puts the key and utility in a restricted local directory. It does not create a family account, export a key to G: or populate a recovery kit. Save a secure copy of the key and the matching drive configuration separately. Confirm the first backup after closing Momentum.

## Member deletion

Deleting a family member removes their live records immediately. Momentum queues a digest of the account number and username for backup cleanup. The next backup refreshes the local pending snapshot. On the next successful backup with the registered G: drive connected, the backup utility removes the member from each authenticated managed archive, checks that the remaining data restores and replaces each changed archive atomically. It then clears the queue. Interrupted cleanup retries at the next backup.

Before restoring or moving the recovery kit to another PC, connect G:, open Momentum and wait for a successful backup. Old copies can still contain the member until cleanup succeeds. The restore tool can apply pending removals only when the original live database is available. Manually copied archives, exported files and disconnected copies are outside this process.

## Independent Cloud backups

The Windows task **Momentum - Cloud backup** runs daily at 8 PM Dhaka time with missed-run catch-up and two retries at 30-minute intervals. It needs a signed-in Windows session, internet, valid Wrangler access and local recovery material. Personal backups have their own schedule.

1. The task verifies an encrypted snapshot under `%LOCALAPPDATA%\MomentumCloudBackup\CloudBackups`. Up to three changed snapshots are retained locally.
2. When the registered disk is present, it copies missing snapshots to `G:\Momentum\CloudBackups`. It checks the volume and registration marker, verifies the encrypted records, then rotates the mirror to the newest three snapshot filenames. File modification time can reflect copying. The UTC timestamp in the filename identifies the snapshot.
3. If G: is missing, the local task still runs. Reconnect the registered disk for the next check or use the command below. If a copy fails verification, keep existing files and investigate. The task reports failure on a mirror error. A successful Cloud heartbeat alone does not prove G: was attached.

```powershell
& "$env:LOCALAPPDATA\MomentumCloudBackup\MomentumCloudBackup.exe" --mirror-only
```

This only mirrors existing local archives. Look for **G: verified**. The regular task writes its result to `%LOCALAPPDATA%\MomentumCloudBackup\status`. Also check Task Scheduler after an outage. Unchanged checks do not create new snapshots. Earlier copies can contain deleted accounts until rotation. Follow [Cloud recovery](recovery.md#cloud-archives) before reopening access.

G: is a removable copy. It is not independent offsite storage while attached to the PC. A person with the drive and its matching keys can recover private data. Keep it physically secure and retain a second protected key copy separately. The Cloud deployment also uses a private [Google Drive copy](monitoring.md#private-google-backup-and-email). The owner-authorized script checks every 15 minutes for a changed encrypted archive. The Windows task creates snapshots daily at 20:00 Dhaka with missed-run catch-up. Drive retains up to three verified generations during normal operation. Older files go to Trash. Keep both recovery keys off Drive. The Personal database stays separate.
