"""Offline Cloud archive recovery drill with no real credentials or network."""
import secrets
import sqlite3
import sys
import tempfile
from pathlib import Path
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ops import cloud_backup as c
from unittest.mock import patch

key, data_key = secrets.token_bytes(32), secrets.token_bytes(32)
iv = secrets.token_bytes(12)
blob = iv + AESGCM(data_key).encrypt(iv,b"sample",b"member/fitness")
rows = {"accounts":[["subject","member",1,0]],"records":[["member","fitness",1,blob.hex()]],
        "budgets":[], "retired_usage":[]}
with tempfile.TemporaryDirectory() as tmp:
    folder = Path(tmp)
    with patch.object(c.backup,"now",side_effect=[str(i) for i in range(4)]):
        for i in range(4):
            rows["records"][0][2] = i+1
            c.publish(rows,folder,key,data_key)
    assert len(list(folder.glob("*.mmc"))) == 3
    assert c.publish(rows,folder,key,data_key) == "verified unchanged"
    raw = sorted(folder.glob("*.mmc"))[-1].read_bytes()
    assert b"subject" not in raw
    for corrupted,k in [(raw[:-1],key),(raw,data_key)]:
        try:
            c.unseal(corrupted,k)
        except InvalidTag:
            pass
        else:
            raise AssertionError("Unauthenticated archive")
    target = folder/"restored.db"
    c.recover(c.unseal(raw,key),data_key,target)
    db=sqlite3.connect(target)
    assert db.execute("SELECT revision FROM records").fetchone()==(4,)
    assert not db.execute("SELECT * FROM sessions").fetchall()
    db.close()
print("PASS: Cloud backup retention, recovery, authentication and session exclusion")

with sqlite3.connect(":memory:") as db:
    db.executescript((c.SCHEMA.parent/"monitor.sql").read_text())
    def execute(sql):
        result = db.execute(sql)
        return [{"status":r[0]} for r in result.fetchall()]
    for i in range(2):
        encrypted = c.seal({**rows,"extra":secrets.token_hex(15000)},key)
        c.stage_archive(encrypted,execute)
        c.stage_archive(encrypted,execute)
        assert bytes.fromhex("".join(r[0] for r in db.execute(
            "SELECT payload FROM archive_stage ORDER BY part")))==encrypted
    assert db.execute("SELECT count(DISTINCT version) FROM archive_stage").fetchone()==(1,)
print("PASS: verified encrypted pickup staging and rotation")

with tempfile.TemporaryDirectory() as tmp:
    local = Path(tmp)/"source"
    local.mkdir()
    target = Path(tmp)/"mirror"
    (local/"drive.json").write_text("{}")
    with patch.object(c.backup,"LOCAL",local), patch.object(c.backup,"destination",return_value=None):
        assert c.mirror_registered(local,key,data_key) == "G: disconnected"
    for i in range(5):
        rows["records"][0][2] = i+1
        name = f"cloud-20261230-00000{i}-12345678.mmc"
        (local/name).write_bytes(c.seal(rows,key))
        assert c.mirror_archives(local,target,key,data_key) == "G: verified"
    before = sorted(target.glob("*.mmc"))
    assert len(before)==3 and len(list(local.glob("*.mmc")))==5
    assert all(p.read_bytes()==(local/p.name).read_bytes() for p in before)
    (local/"cloud-20261230-000006-12345678.mmc").write_bytes(b"broken")
    try:
        c.mirror_archives(local,target,key,data_key)
    except ValueError:
        pass
    else:
        raise AssertionError("Copied damaged archive")
    assert sorted(target.glob("*.mmc")) == before
print("PASS: disconnected drive, verified rotation and failed mirror preservation")

from ops.check_scheduler import check
assert check(lambda _sql: []) == "missing"
for seconds, expected in ((-1,"unknown"),(2100,"current"),(2101,"overdue")):
    assert check(lambda _sql: [{"age":seconds,"status":"ok"}]) == expected
print("PASS: independent scheduler probe, missing and stale heartbeats")
