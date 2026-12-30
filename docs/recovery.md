# Restore Momentum on Windows

[Home](../README.md) · [Backup schedule and locations](backups.md) · [Source repository](https://github.com/nazmul4532/Momentum)

**Stop before creating a new owner.** Restoring brings back the accounts already in the snapshot. Use the original Momentum sign-in credentials after restoration. A recovery key decrypts backups. It is not a login password.

## 1. Gather the recovery materials

- A verified `.mmb` archive from `G:\Momentum\Backups`. Names use UTC. Choose a snapshot from before the data loss.
- The matching **Recovery-Key.txt**. The original PC uses `%LOCALAPPDATA%\MomentumRecovery\Recovery-Key.txt`. For the prepared removable kit, see `G:\Momentum\RESTORE.txt` for the offline copy. Store the key securely. Never paste its contents into Git, an issue or a chat.
- A trusted **MomentumBackup.exe**. Use the installed copy or `G:\Momentum\Recovery\dist\MomentumBackup.exe` from a trusted kit. If the drive may have been altered, [build from trusted source](development.md). Checksums stored only on that drive cannot prove who made the files.
- The target Windows user account and a local NTFS disk. Momentum reapplies Windows protection for the account performing the restore.

**If there is no archive**, a key, application binary or Git checkout alone cannot recreate your records. Preserve any surviving live database and its sidecars. Check the original PC for a pending encrypted file. Do not initialize a new key over an existing one.

## 2. Protect the current state

Close the desktop app, any development server and connected phone pages. If you are recovering deleted data, disconnect G: before closing Momentum to avoid rotating an older copy. Wait for any active backup to finish, then reconnect the drive. Keep a separate copy of the archives you want to preserve.

For a replacement PC, do not launch Momentum until you have restored. For an existing PC, leave the original database untouched while you test the archive.

## 3. Verify a snapshot

Run these blocks in the same PowerShell window. They use the installed utility and local key by default. On a replacement PC, set **both** paths to the trusted recovery utility and saved key before continuing. Use the offline instructions if you only have the drive.

~~~powershell
$tool = "$env:LOCALAPPDATA\MomentumRecovery\MomentumBackup.exe"
$key = "$env:LOCALAPPDATA\MomentumRecovery\Recovery-Key.txt"
$archives = @(Get-ChildItem -LiteralPath 'G:\Momentum\Backups' -File -Filter '*.mmb' |
    Sort-Object Name -Descending)
if (!$archives.Count) { throw 'No family archive found. Stop here.' }
$archives | Select-Object Name,Length,LastWriteTime
$copy = $archives[0]
~~~

The first entry is the newest. For an older copy, select an existing index such as `$copy = $archives[1]` before verifying.

~~~powershell
if (!(Test-Path -LiteralPath $tool -PathType Leaf)) { throw 'Locate the trusted utility first' }
if (!(Test-Path -LiteralPath $key -PathType Leaf)) { throw 'Locate the matching key first' }
& $tool verify $copy.FullName --key $key
if ($LASTEXITCODE -ne 0) { throw 'Verification failed. Stop here.' }
~~~

Verification performs an isolated temporary restore. If it fails, check the key and drive, then try an older archive. Do not remove any copy during troubleshooting.

## 4. Restore without overwriting records

For a drill or an existing PC, restore to a fresh directory first. This command leaves the live database alone.

~~~powershell
$out = Join-Path $env:LOCALAPPDATA ("Momentum-Restored-" + [guid]::NewGuid() + "\family.sqlite3")
& $tool restore $copy.FullName --key $key --output $out
if ($LASTEXITCODE -ne 0) { throw 'Restore failed. Keep the original files.' }
Write-Output $out
~~~

**For a drill**, stop here. Keep the restored database private.

**For a fresh Windows profile**, you may instead use the following command after verification. It writes directly to the default location and refuses an existing database or SQLite sidecars.

~~~powershell
& $tool restore $copy.FullName --key $key
if ($LASTEXITCODE -ne 0) { throw 'Restore stopped. Check the destination and original files.' }
~~~

**To recover an existing installation**, keep the app closed. Preserve the original `%LOCALAPPDATA%\Momentum\family.sqlite3` and any matching `-wal`, `-shm` and `-journal` files together in a separate private folder. When the destination is empty, copy the staged `family.sqlite3` into `%LOCALAPPDATA%\Momentum`. Never mix an older database with newer sidecars.

## 5. Resume safely

1. Launch Momentum under the same Windows login that restored the database. If you see **Create owner account**, stop. Recheck the path and Windows user.
2. Sign in and verify a known workout, a weight entry and a journal page. Account access reflects the snapshot date. Review family access and change any passwords that were replaced after that date.
3. On a new PC, restore the original **Recovery-Key.txt** and matching **drive.json** to `%LOCALAPPDATA%\MomentumRecovery` before installing the task. The prepared kit contains `G:\Momentum\Recovery\drive.json`. Keep the registered disk's `drive-id` intact. Follow [task installation](backups.md) from the trusted kit root or built repository. If the registration is missing, preserve the original disk and key and use a fresh destination for new backups.
4. Reconfirm the [personal Tailscale network](accounts-and-phones.md) before enabling phone access. Reinstall any local AI models you need.
5. Confirm a verified backup on normal desktop exit before retiring the old PC. A restored copy does not recover changes made after the selected snapshot.

## Separate Momentum Cloud key

The Personal archives do not contain cloud accounts or the cloud database. The Cloudflare Worker uses its own 32-byte DATA_KEY. The Windows-protected deployment copy is stored outside version control in `.secrets/cloud-storage.dpapi` under the Personal checkout. The offline copy is `G:\Momentum\Keys\Cloud-storage-key.sealed`. It requires the matching Personal recovery key. Losing the Worker secret and both copies makes encrypted cloud records unrecoverable.

For an authorized restore, keep the site closed and restore the correct D1 snapshot first. The sealed file uses a 12-byte nonce followed by AES-GCM ciphertext and tag. The protection key is the base64-decoded Recovery-Key.txt and associated data is the UTF-8 label `Momentum Cloud storage key v1`. Decryption returns the original base64 DATA_KEY string. Transfer it directly into the Worker secret through a trusted local process. Never print it, paste it in chat, or commit it. Verify a test account before restoring access and reconcile subsequent deletions. The sealed key is not a copy of D1.

## Cloud archives

For a Drive restore, download the desired .mmc file from the private Momentum Cloud backups folder. Verify its SHA-256 matches the 64 hexadecimal characters in the filename. This detects copy errors. Authenticate the archive with the original keys before trusting any content. On the original PC, from the public checkout with its Python environment active, run the following command with the actual download path.

```powershell
python ops/cloud_backup.py "C:\path\to\cloud-EXAMPLE.mmc" --keys "$env:LOCALAPPDATA\MomentumCloudBackup"
```

This verifies recovery in memory without writing a restored database. On a replacement PC use the separately protected Keys folder containing both Recovery-Key.txt and Cloud-storage-key.sealed. Keep these files off Drive. Check revocations and deletions before any restored service is accessible. Signed-out visitor tickets are excluded.


The scheduled task now uses the local `MomentumRecovery/Recovery-Key.txt` and `MomentumCloudBackup/Cloud-storage-key.sealed` under local app data. The Windows utility automatically uses those for archives in its local CloudBackups folder. For a downloaded archive, supply `--keys` pointing at a directory containing both recovery files. Keep both files out of Google Drive.

For an offline drill on a trusted Windows PC, use the installed utility or the copy in the recovery kit. Keep the original archive and sibling Keys directory together. Replace the placeholder with the actual filename.

```powershell
& "G:\Momentum\Recovery\dist\MomentumCloudBackup.exe" "G:\Momentum\CloudBackups\cloud-EXAMPLE.mmc"
```

This verifies the archive, restores into memory and checks that records decrypt. Add `--restore-copy D:\secure\new.sqlite3` for a new isolated SQLite database in a protected folder. This copy contains readable account metadata and encrypted records. Protect it like production data. No command here writes to D1.

The independent archive covers accounts, encrypted synced fitness and journal records, and usage counters. It excludes sessions, pending logins, deployment secrets, relay state and tab-only data. For disaster recovery, provision a clean staging database using the matching Cloud schema. Apply `cloud/monitor.sql` separately for fresh monitoring tables. Import the validated tables privately, restore the matching DATA_KEY and configure fresh service credentials. Reconcile deletions and disabled users since the snapshot. Confirm account isolation, sign-in and saves before switching the Worker binding. Preserve the previous database for rollback. This cutover is manual.
