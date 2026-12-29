"""Portable encrypted snapshots. Never execute database code from an archive."""

import argparse
import hashlib
import base64
import json
import os
import secrets
import sqlite3
import sys
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from backend import signin
from backend.accounts import Accounts, HOME

LOCAL = HOME.parent / "MomentumRecovery"
KEY = LOCAL / "Recovery-Key.txt"
DB = HOME / "family.sqlite3"
MAGIC = b"Momentum-v1\0"
PATTERN = "momentum-????????-??????-????????.mmb"


def encode(x):
    return base64.b64encode(x).decode("ascii")


def decode(x):
    return base64.b64decode(x, validate=True)


def now():
    return datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")


def packed(data):
    return json.dumps(
        data, sort_keys=True, allow_nan=False, separators=(",", ":")
    ).encode()


def check(db):
    if (
        db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]
        or db.execute("PRAGMA foreign_key_check").fetchone()
    ):
        raise ValueError("Database integrity check failed")
    if db.execute(
        "SELECT count(*) FROM users WHERE owner=1 AND disabled=0"
    ).fetchone() != (1,):
        raise ValueError("Missing active owner")


def snapshot(path):
    # SQLite online backup captures a consistent checkpoint, including committed WAL changes.
    with closing(sqlite3.connect(":memory:")) as db:
        with closing(
            sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True, timeout=10)
        ) as source:
            source.execute("PRAGMA trusted_schema=OFF")
            source.backup(db, pages=256)
        db.execute("PRAGMA trusted_schema=OFF")
        if db.execute("SELECT count(*) FROM users").fetchone() == (0,):
            return None
        check(db)
        users = []
        for uid, name, owner, salt, verifier, disabled, revision, journal in db.execute(
            "SELECT id,name,owner,salt,verifier,disabled,revision,journal FROM users ORDER BY id"
        ):
            value = (
                signin.unseal(journal, str(uid).encode())
                if journal is not None
                else None
            )
            if value is not None:
                json.loads(value)
            users.append(
                [
                    uid,
                    name,
                    owner,
                    encode(salt),
                    encode(verifier),
                    disabled,
                    revision,
                    value,
                ]
            )
        diary = [
            [uid, day, v, signin.unseal(body, f"diary/{uid}/{day}".encode())]
            for uid, day, v, body in db.execute(
                "SELECT uid,day,version,body FROM diary ORDER BY uid,day"
            )
        ]
        identities = [
            [encode(subject), uid]
            for subject, uid in db.execute(
                "SELECT subject,uid FROM identities ORDER BY uid"
            )
        ]
        cfg = db.execute("SELECT client FROM provider WHERE id=1").fetchone()
        return dict(
            users=users,
            diary=diary,
            identities=identities,
            provider=signin.unseal(cfg[0], b"google") if cfg else None,
        )


def rebuild(data, target):
    # Use a fresh schema, bound parameters and the restoring user's Windows protection.
    if target.exists():
        raise FileExistsError(target)
    store = Accounts(target)
    with closing(store.db()) as db, db:
        db.execute("PRAGMA foreign_keys=ON")
        for uid, name, owner, salt, verifier, disabled, revision, journal in data[
            "users"
        ]:
            db.execute(
                "INSERT INTO users(id,name,owner,salt,verifier,disabled,revision,journal) VALUES(?,?,?,?,?,?,?,?)",
                (
                    uid,
                    name,
                    owner,
                    decode(salt),
                    decode(verifier),
                    disabled,
                    revision,
                    (
                        signin.seal(journal, str(uid).encode())
                        if journal is not None
                        else None
                    ),
                ),
            )
        for uid, day, v, body in data["diary"]:
            db.execute(
                "INSERT INTO diary(uid,day,version,body) VALUES(?,?,?,?)",
                (uid, day, v, signin.seal(body, f"diary/{uid}/{day}".encode())),
            )
        for subject, uid in data["identities"]:
            db.execute(
                "INSERT INTO identities(subject,uid) VALUES(?,?)",
                (decode(subject), uid),
            )
        if data["provider"] is not None:
            db.execute(
                "INSERT INTO provider(id,client) VALUES(1,?)",
                (signin.seal(data["provider"], b"google"),),
            )
    if snapshot(target) != data:
        raise ValueError("Restored records differ")


def restore(data, target):
    if any(
        Path(str(target) + suffix).exists()
        for suffix in ("", "-wal", "-shm", "-journal")
    ):
        raise FileExistsError(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as folder:
        stage = Path(folder) / "family.sqlite3"
        rebuild(data, stage)
        # Exclusive create on NTFS, refusing even a concurrently-created target.
        os.link(stage, target)


def archive(data, key, stamp):
    nonce = secrets.token_bytes(12)
    name = "momentum-" + stamp + "-" + nonce[:4].hex() + ".mmb"
    raw = packed({"name": name, "data": data})
    return MAGIC + nonce + AESGCM(key).encrypt(nonce, raw, MAGIC)


def unpack(raw, key):
    if not raw.startswith(MAGIC):
        raise ValueError("Unknown backup format")
    n = len(MAGIC)
    value = json.loads(AESGCM(key).decrypt(raw[n : n + 12], raw[n + 12 :], MAGIC))
    if Path(value["name"]).name != value["name"] or not Path(value["name"]).match(
        PATTERN
    ):
        raise ValueError("Bad archive name")
    return value


def atomic(path, raw):
    part = path.with_name(path.name + "." + secrets.token_hex(8) + ".part")
    try:
        with part.open("xb") as f:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        if part.read_bytes() != raw:
            raise OSError("Write verification failed")
        os.replace(part, path)
    finally:
        part.unlink(missing_ok=True)


def publish(folder, raw, key):
    value = unpack(raw, key)
    target = folder / value["name"]
    if not target.exists():
        atomic(target, raw)
    if target.read_bytes() != raw:
        raise OSError("Backup name conflict")
    # Only remove authenticated archives created by this installation. Keep one
    # for each of the last three changed snapshots, regardless of date.
    verified = []
    for path in sorted(folder.glob(PATTERN), reverse=True):
        if path.is_symlink() or not path.is_file():
            continue
        record = unpack(path.read_bytes(), key)
        if record["name"] != path.name:
            raise ValueError("Unexpected archive name")
        verified.append(path)
    for path in verified[3:]:
        if path != target:
            path.unlink()
    return target.name


def volume():
    import win32api

    return "%08X" % (win32api.GetVolumeInformation("G:\\")[1] & 0xFFFFFFFF)


def initialize():
    if os.name != "nt":
        raise OSError("Windows required")
    local = LOCAL / "drive.json"
    marker = Path("G:/Momentum/drive-id")
    if local.exists() or marker.exists():
        raise FileExistsError("Already configured")
    serial = volume()
    if not KEY.exists():
        with KEY.open("x", encoding="ascii") as out:
            out.write(encode(AESGCM.generate_key(bit_length=256)) + "\n")
    if len(decode(KEY.read_text(encoding="ascii").strip())) != 32:
        raise ValueError()
    folder = marker.parent / "Backups"
    folder.mkdir(parents=True, exist_ok=True)
    if any(folder.iterdir()):
        raise FileExistsError("Use a new empty backup folder")
    pin = secrets.token_hex(16)
    marker.write_text(pin, encoding="ascii")
    atomic(local, packed(dict(serial=serial, pin=pin)))
    return "Backup drive registered"


def destination():
    config = json.loads((LOCAL / "drive.json").read_bytes())
    root = Path("G:/Momentum")
    folder = root / "Backups"
    if not Path("G:/").exists():
        return None
    if volume() != config["serial"]:
        return None
    if (
        root.is_symlink()
        or root.is_junction()
        or folder.is_symlink()
        or folder.is_junction()
    ):
        raise ValueError()
    if (root / "drive-id").read_text(encoding="ascii") != config["pin"]:
        raise ValueError()
    if not folder.is_dir():
        raise FileNotFoundError(folder)
    return folder


def removal_tags():
    if not DB.is_file():
        return set()
    with closing(sqlite3.connect(DB, timeout=10)) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='backup_removals'").fetchone():
            return set()
        return {row[0] for row in db.execute("SELECT tag FROM backup_removals")}


def redact(data, tags):
    removed = {uid for uid, name, owner, *_ in data["users"]
               if not owner and hashlib.sha256(f"{uid}/{name}".encode()).digest() in tags}
    if not removed:
        return False
    for table, column in (("users", 0), ("diary", 0), ("identities", 1)):
        data[table] = [row for row in data[table] if row[column] not in removed]
    return True


def clean_copies(folder, key, tags):
    # Only replace authenticated managed copies after testing the remaining data.
    for path in folder.glob(PATTERN):
        if path.is_symlink() or not path.is_file():
            raise ValueError("Unexpected archive")
        record = unpack(path.read_bytes(), key)
        if record["name"] != path.name:
            raise ValueError("Archive name mismatch")
        if not redact(record["data"], tags):
            continue
        with TemporaryDirectory(dir=LOCAL) as tmp:
            rebuild(record["data"], Path(tmp) / "check.sqlite3")
        nonce = secrets.token_bytes(12)
        raw = MAGIC + nonce + AESGCM(key).encrypt(nonce, packed(record), MAGIC)
        if unpack(raw, key) != record:
            raise ValueError("Redaction verification failed")
        atomic(path, raw)
    with closing(sqlite3.connect(DB, timeout=10)) as db, db:
        db.execute("PRAGMA trusted_schema=OFF")
        db.executemany("DELETE FROM backup_removals WHERE tag=?", [(tag,) for tag in tags])


def run(key):
    tags = removal_tags()
    pending = LOCAL / "pending.mmb"
    data = snapshot(DB) if DB.is_file() else None
    if data is not None:
        if not pending.exists() or unpack(pending.read_bytes(), key)["data"] != data:
            raw = archive(data, key, now())
            if unpack(raw, key)["data"] != data:
                raise ValueError()
            atomic(pending, raw)
    folder = destination()
    if not folder:
        return "Drive unavailable. Will retry automatically."
    if tags and data is not None:
        clean_copies(folder, key, tags)
    if not pending.exists():
        return "Waiting for the first configured Momentum account."
    raw = pending.read_bytes()
    value = unpack(raw, key)
    previous = max(folder.glob(PATTERN), default=None)
    if previous:
        earlier = unpack(previous.read_bytes(), key)
        if earlier["name"] != previous.name:
            raise ValueError()
        if earlier["data"] == value["data"]:
            pending.unlink()
            return "Verified unchanged " + previous.name
        if previous.name >= value["name"]:
            raise ValueError("Check system time")
    # Exercise full recovery locally before publishing and retiring any old copy.
    with TemporaryDirectory(dir=LOCAL) as tmp:
        rebuild(value["data"], Path(tmp) / "check.sqlite3")
    name = publish(folder, raw, key)
    pending.unlink()
    return "Verified backup " + name


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "action", choices=["init", "run", "verify", "restore", "status"]
    )
    parser.add_argument("archive", nargs="?", type=Path)
    parser.add_argument("--key", type=Path, default=KEY)
    parser.add_argument("--output", type=Path, default=DB)
    args = parser.parse_args()
    status = LOCAL / "status.json"
    try:
        if args.action == "init":
            print(initialize())
            return 0
        if args.action == "status":
            print(status.read_text())
            return 0
        key = decode(args.key.read_text(encoding="ascii").strip())
        if args.action == "run":
            import msvcrt

            with (LOCAL / "backup.lock").open("a+b") as lock:
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
                message = run(key)
                atomic(status, packed(dict(utc=now(), result=message)))
                print(message)
            return 0
        if not args.archive:
            parser.error("Specify a backup file")
        data = unpack(args.archive.read_bytes(), key)["data"]
        if args.action == "verify":
            with TemporaryDirectory() as tmp:
                rebuild(data, Path(tmp) / "check.sqlite3")
            print("Verified full restore in an isolated folder.")
        else:
            redact(data, removal_tags())
            restore(data, args.output)
            print("Restored to", args.output)
        return 0
    except Exception as error:
        message = (
            "Operation failed: "
            + type(error).__name__
            + ". Check drive, recovery key, clock and destination. Existing databases are never overwritten."
        )
        if args.action == "run":
            atomic(status, packed(dict(utc=now(), error=message)))
        print(message, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
