# Momentum Windows recovery

## Preserve the recovery key first

Copy %LOCALAPPDATA%\MomentumRecovery\Recovery-Key.txt to your password manager or a separate secure offline location. Keep it away from G: and Git. Anyone with the key and a backup can recover the entire family's data. Losing both this Windows profile and the key prevents restoration. Do not rotate the key by editing the file.

## What runs

The limited Task Scheduler job **Momentum - Encrypted backups** runs at sign-in and every 30 minutes while that Windows user is signed in. Missed runs can catch up. A normal desktop exit also requests a check. The app and AI can remain closed. A powered-off or sleeping PC cannot back up live changes. The task never wakes the PC.

The source is %LOCALAPPDATA%\Momentum\family.sqlite3. With no configured account it waits. Only committed data is captured. A SQLite online snapshot is read in memory. The utility repackages account, password verifier, workout, weight, profile, diary, linked Google identity and Google configuration records under AES-256-GCM. It restores them to a temporary database and checks the result before publishing. Invitations, pending access requests, active sessions, Tailscale settings, browser drafts, playlists and model files are excluded. The individual JSON export is a separate, unencrypted workout export.

If G: is absent the most recent pending state remains encrypted on the PC. Later checks replace that pending copy with newer committed data. The job checks the registered volume serial and a marker before writing. Reconnect that drive as G: and leave the PC signed in until a run succeeds. Never erase drive-id. The backup directory holds the three most recent distinct snapshots, even on the same day. The routine rereads and authenticates archives before pruning. An interrupted write or damaged archive may leave extra files. Preserve all copies and investigate instead of deleting them blindly.

## Check and run

The PC owner can check Profile → Your data. For the scheduler and filesystem use PowerShell.

~~~powershell
$tool = "$env:LOCALAPPDATA\MomentumRecovery\MomentumBackup.exe"
& $tool status
Get-ScheduledTaskInfo -TaskName 'Momentum - Encrypted backups'
Get-ChildItem -LiteralPath G:\Momentum\Backups -Filter '*.mmb'
& $tool run
~~~

A successful check can mean waiting for setup or the drive. Confirm a verified status and a dated .mmb file before relying on recovery. File names and status timestamps use UTC. Check after major changes, verify a backup monthly, and test recovery quarterly. Keep the drive safely disconnected between backup windows if possible. A separate protected copy is useful against theft, disk failure or ransomware. Three local snapshots cannot guarantee zero loss.

## Restore

1. Close Momentum and any development server. Pause the scheduled task if it exists. Preserve the original database and any matching -wal, -shm and -journal files together before making changes. Work from an intact copy. Use a trusted build of the recovery executable. An exFAT removable drive and its checksums can both be modified.
2. On the target Windows account, obtain the recovery key from its separate secure location. Set the paths below. Use local NTFS for the output. The newest file is selected by name. If damaged, try an older one. Run verification before restoration.
3. The commands below restore to a **new** folder for inspection. Existing files are never overwritten.

~~~powershell
$tool = "$env:LOCALAPPDATA\MomentumRecovery\MomentumBackup.exe"
$key = "$env:LOCALAPPDATA\MomentumRecovery\Recovery-Key.txt"
$copy = Get-ChildItem -LiteralPath G:\Momentum\Backups -Filter '*.mmb' |
    Sort-Object Name -Descending | Select-Object -First 1
if (!$copy) { throw 'No backup archive found' }
& $tool verify $copy.FullName --key $key
if ($LASTEXITCODE) { throw 'Verification failed' }
$out = "$env:LOCALAPPDATA\Momentum-Restored\family.sqlite3"
& $tool restore $copy.FullName --key $key --output $out
if ($LASTEXITCODE) { throw 'Restore failed' }
~~~

4. On a replacement PC, point $tool to the trusted recovery executable and $key to the saved key file. Restore under the Windows account that will run Momentum. Windows protection is reapplied for that user. With Momentum closed, put the restored family.sqlite3 into %LOCALAPPDATA%\Momentum only after moving any existing database and sidecars to a safe separate folder. If no database exists, omitting --output restores directly into the default location.
5. Sign in locally. Verify profile, diary entries and workouts before resuming backups. Restored passwords and linked identities reflect the archive date. Rotate credentials that changed later. Reconfirm the intended Tailscale network separately before phone access.
6. When moving to a new PC, keep the existing archives intact. Use your saved Recovery-Key.txt and the drive.json from the original local recovery directory or verified recovery kit. Place both files in %LOCALAPPDATA%\MomentumRecovery under the new Windows user before running the installer. The drive.json file contains only the volume identifier and matching drive marker. If drive.json is unavailable, save the old G:\Momentum folder intact under a different name and install a fresh backup destination and key for new snapshots. Retain the old key with the secure recovery materials. Review the three-copy policy before removing older archives.

## Initial installation from source

Build the two Windows programs. With a new empty G:\Momentum\Backups directory, run the following as the same Windows user who owns the database. Check the drive before supplying its serial. The installer creates a restricted local directory, installs the utility, checks the destination and registers the task.

~~~powershell
Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='G:'" | Select-Object VolumeName,VolumeSerialNumber
.\ops\install-backup.ps1 -ExpectedVolumeSerial 'REPLACE_WITH_VERIFIED_SERIAL'
~~~

Keep the trusted recovery executable and this document accessible. The installed task runs only from the local PC. To pause it, use Disable-ScheduledTask -TaskName 'Momentum - Encrypted backups'. Use Enable-ScheduledTask with the same name to resume.
