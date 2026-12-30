"""Controller for encrypted exports of durable Cloud data. Never export sessions."""
import argparse
import hashlib
import base64
import json
import os
import re
from pathlib import Path
import secrets
import sqlite3
import subprocess
import sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from ops import backup

HOME = Path(os.environ.get("LOCALAPPDATA", ".")) / "MomentumCloudBackup"
SCHEMA = Path(getattr(sys,"_MEIPASS",Path(__file__).resolve().parents[1])) / "cloud/schema.sql"
MAGIC = b"Momentum Cloud export v1\0"
TABLES = ("accounts", "records", "budgets", "retired_usage")
QUERY = """
SELECT 'accounts' t, subject a, code b, created c, disabled d FROM accounts
UNION ALL SELECT 'records', account, slot, revision, hex(data) FROM records
UNION ALL SELECT 'budgets', day, subject, used, NULL FROM budgets
UNION ALL SELECT 'retired_usage', day, used, NULL, NULL FROM retired_usage
ORDER BY 1,2,3
"""


def execute(query):
    # One read statement for a consistent snapshot. Only ciphertext and metadata
    # cross this pipe. Never materialize plaintext SQL or log command output.
    modules = HOME / "node_modules"
    command = [str(modules/"node-win-x64/bin/node.exe"), str(modules/"wrangler/bin/wrangler.js"),
               "d1", "execute", "momentum-beta", "--remote", "--json", "--command", query,
               "--config", str(HOME/"wrangler.jsonc")]
    # Restore native DLL lookup for Node when packaged with PyInstaller.
    if getattr(sys, "frozen", False):
        import ctypes
        ctypes.windll.kernel32.SetDllDirectoryW(None)
    result = subprocess.run(command, cwd=HOME, capture_output=True, timeout=150,
                            stdin=subprocess.DEVNULL, creationflags=subprocess.CREATE_NO_WINDOW,
                            env={**os.environ, "WRANGLER_SEND_METRICS":"false","WRANGLER_LOG":"log"})
    if result.returncode:
        raise RuntimeError("D1 read failed. Check Wrangler login and network.")
    batch, = json.loads(result.stdout)
    if not batch.get("success") or not isinstance(batch["results"],list):
        raise ValueError("Incomplete D1 response")
    return batch["results"]


def read_cloud():
    batch = execute(QUERY)
    rows = {key:[] for key in TABLES}
    for r in batch:
        size = {"accounts":4, "records":4, "budgets":3, "retired_usage":2}[r["t"]]
        rows[r["t"]].append([r[k] for k in "abcd"[:size]])
    return rows


def recover(rows, data_key, target=":memory:"):
    # Rebuild using fixed schema and parameters. No production writes.
    if set(rows) != set(TABLES):
        raise ValueError("Unexpected tables")
    if target != ":memory:":
        with Path(target).open("xb"):
            pass
    db = sqlite3.connect(target)
    try:
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript(SCHEMA.read_text(encoding="utf8"))
        with db:
            db.executemany("INSERT INTO accounts VALUES(?,?,?,?)", rows["accounts"])
            db.executemany("INSERT INTO budgets VALUES(?,?,?)", rows["budgets"])
            db.executemany("INSERT INTO retired_usage VALUES(?,?)", rows["retired_usage"])
            for code, slot, rev, value in rows["records"]:
                raw = bytes.fromhex(value)
                # Authenticate every encrypted record against its original scope.
                AESGCM(data_key).decrypt(raw[:12], raw[12:], (code+"/"+slot).encode())
                db.execute("INSERT INTO records VALUES(?,?,?,?)", (code,slot,rev,raw))
            if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise ValueError("Integrity failure")
    finally:
        db.close()


def seal(rows, key):
    iv = secrets.token_bytes(12)
    return MAGIC + iv + AESGCM(key).encrypt(iv,backup.packed(rows),MAGIC)


def unseal(data, key):
    if not data.startswith(MAGIC):
        raise ValueError("Wrong format")
    payload = data[len(MAGIC):]
    return json.loads(AESGCM(key).decrypt(payload[:12],payload[12:],MAGIC))


def publish(rows, folder, key, data_key):
    recover(rows, data_key)
    previous = sorted(folder.glob("cloud-*.mmc"),reverse=True)
    for p in previous:
        if not p.is_file() or p.is_symlink():
            raise ValueError("Invalid archive")
    if previous:
        last = unseal(previous[0].read_bytes(), key)
        if last["accounts"] and not rows["accounts"]:
            raise ValueError("Unexpected empty account list")
        if last == rows:
            return "verified unchanged"
    filename = folder/("cloud-"+backup.now()+"-"+secrets.token_hex(4)+".mmc")
    backup.atomic(filename,seal(rows,key))
    restored = unseal(filename.read_bytes(),key)
    if restored != rows:
        raise ValueError("Archive mismatch")
    recover(restored,data_key)
    for p in previous[2:]:
        unseal(p.read_bytes(),key)
        p.unlink()
    return "saved and verified"


def mirror_archives(local, target, key, data_key):
    """Keep the newest three authenticated snapshots across both folders on G:."""
    if not local.is_dir() or local.is_symlink() or local.is_junction():
        raise ValueError("Invalid source")
    if target.is_symlink() or target.is_junction():
        raise ValueError("Invalid mirror")
    target.mkdir(exist_ok=True)
    if local.samefile(target):
        raise ValueError("Source and mirror must differ")

    def snapshots(folder):
        files = {}
        for path in folder.glob("cloud-*.mmc"):
            if not re.fullmatch(r"cloud-[0-9]{8}-[0-9]{6}-[a-f0-9]{8}\.mmc", path.name):
                continue
            if path.is_symlink() or not path.is_file() or path.stat().st_nlink != 1:
                raise ValueError("Unsafe snapshot")
            files[path.name] = path
        return files

    source, existing = snapshots(local), snapshots(target)
    if not source:
        raise ValueError("Missing local archive")
    names = sorted(source.keys() | existing.keys(), reverse=True)
    for name in names:
        if name in existing:
            raw = existing[name].read_bytes()
            recover(unseal(raw,key),data_key)
            if name in source and source[name].read_bytes() != raw:
                raise ValueError("Conflicting snapshot")
    for name in names[:3]:
        if name not in existing:
            raw = source[name].read_bytes()
            recover(unseal(raw,key),data_key)
            backup.atomic(target/name,raw)
            recover(unseal((target/name).read_bytes(),key),data_key)
    for name in names[3:]:
        if name in existing:
            existing[name].unlink()
    return "G: verified"


def mirror_registered(local, key, data_key):
    if not (backup.LOCAL/"drive.json").is_file():
        return "G: unconfigured"
    registered = backup.destination()
    if registered is None:
        return "G: disconnected"
    return mirror_archives(local, registered.parent/"CloudBackups",key,data_key)


def stage_archive(raw, run=execute):
    # Only a completed generation becomes visible. SQL contains generated hex only.
    if not raw.startswith(MAGIC) or len(raw)>2_000_000:
        raise ValueError("Unsupported offsite archive")
    version = hashlib.sha256(raw).hexdigest()
    if run("SELECT status FROM service_health WHERE name='archive'") == [{"status":version}]:
        return
    for index, offset in enumerate(range(0,len(raw),12000)):
        part = raw[offset:offset+12000].hex()
        run(f"INSERT OR REPLACE INTO archive_stage VALUES('{version}',{index},'{part}')")
    run(f"INSERT OR REPLACE INTO service_health VALUES('archive',unixepoch(),'{version}')")
    run(f"DELETE FROM archive_stage WHERE version<>'{version}'")


def heartbeat(status):
    if status not in ("ok","failed"):
        raise ValueError("Unknown status")
    execute("INSERT OR REPLACE INTO service_health VALUES('backup',unixepoch(),'"+status+"')")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", nargs="?")
    parser.add_argument("--mirror-only",action="store_true")
    parser.add_argument("--restore-copy")
    parser.add_argument("--keys",type=Path)
    args=parser.parse_args()
    if not args.archive and (args.keys or args.restore_copy):
        parser.error("An archive is required")
    if args.mirror_only and args.archive:
        parser.error("Cannot mirror during recovery")
    keys = HOME
    if args.archive and (args.keys or Path(args.archive).resolve().parent != HOME/"CloudBackups"):
        keys = args.keys or Path(args.archive).resolve().parent.parent/"Keys"
    key_file = backup.KEY if keys == HOME else keys/"Recovery-Key.txt"
    master = backup.decode(key_file.read_text().strip())
    sealed = (keys/"Cloud-storage-key.sealed").read_bytes()
    data_key = base64.b64decode(AESGCM(master).decrypt(
        sealed[:12], sealed[12:], b"Momentum Cloud storage key v1"),validate=True)
    if args.archive:
        rows = unseal(Path(args.archive).read_bytes(),master)
        recover(rows,data_key,args.restore_copy or ":memory:")
        return "recovery verified"
    folder=HOME/"CloudBackups"
    folder.mkdir(exist_ok=True)
    if folder.is_symlink() or folder.is_junction():
        raise ValueError("Invalid destination")
    if args.mirror_only:
        return mirror_registered(folder,master,data_key)
    result = publish(read_cloud(),folder,master,data_key)
    if (HOME/"drive.enabled").is_file():
        stage_archive(max(folder.glob("cloud-*.mmc")).read_bytes())
    mirror = mirror_registered(folder,master,data_key)
    heartbeat("ok")
    return result + " / " + mirror


if __name__ == "__main__":
    try:
        outcome = main()
    except Exception as error:
        if len(sys.argv)==1:
            try:
                heartbeat("failed")
            except Exception:
                pass  # An unreachable D1 is detected by the missing heartbeat.
            backup.atomic(HOME/"status", (backup.now()+" failed: "+type(error).__name__).encode())
        print("Cloud backup failed:",type(error).__name__,file=sys.stderr)
        sys.exit(1)
    if len(sys.argv)==1:
        backup.atomic(HOME/"status",(backup.now()+" "+outcome).encode())
    print(outcome)
