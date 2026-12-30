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
