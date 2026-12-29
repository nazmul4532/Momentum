"""Isolated backup, rotation and restore test. No production database or keys."""

import sys, tempfile, secrets, sqlite3
from pathlib import Path
from contextlib import closing
from unittest.mock import patch
from cryptography.exceptions import InvalidTag

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ops import backup as b

with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    vault = root / "vault"
    vault.mkdir()
    store = b.Accounts(root / "test.sqlite3")
    details = dict(name="owner", password=secrets.token_urlsafe(25))

    def call(action, data, token=""):
        return store.handle(action, data, token, False, "127.0.0.1")

    token = call("setup", details)["token"]
    state = dict(
        version=1,
        profile=dict(name="Synthetic", quiet=True, gear="Freehand only"),
        days={},
        weights={"2026-12-01": 67.8},
    )
    call("journal", dict(state=state, revision=0), token)
    note = "Temporary journal text \u2605"
    call("diary", dict(day="2026-12-01", op="write", body=note, version=""), token)
    with closing(store.db()) as db, db:
        db.execute(
            "INSERT INTO provider(id,client) VALUES(1,?)",
            (b.signin.seal('{"test":true}', b"google"),),
        )
        db.execute(
            "INSERT INTO identities(subject,uid) VALUES(?,1)",
            (secrets.token_bytes(32),),
        )
    call("invite", {}, token)
    key = secrets.token_bytes(32)
    data = b.snapshot(store.path)
    with patch.object(b, "LOCAL", root), patch.object(
        b, "DB", store.path
    ), patch.object(b, "destination", return_value=None):
        b.run(key)
        assert (root / "pending.mmb").exists()
        with patch.object(b, "destination", return_value=vault):
            b.run(key)
            assert "unchanged" in b.run(key)
            assert not (root / "pending.mmb").exists()
    unrelated = vault / "family-notes.txt"
    unrelated.write_text("keep")
    for tick, i in enumerate([1, 2, 3, 4, 4]):
        raw = b.archive(data, key, "2099010%d-12000%d" % (i, tick))
        b.publish(vault, raw, key)
    assert len(list(vault.glob(b.PATTERN))) == 3 and unrelated.exists()
    assert {p.name[9:17] for p in vault.glob(b.PATTERN)} == {"20990103", "20990104"}
    assert note.encode() not in raw and details["password"].encode() not in raw
    for damaged, k in [(raw[:-1], key), (raw, bytes(32))]:
        try:
            b.unpack(damaged, k)
        except InvalidTag:
            pass
        else:
            raise AssertionError("Archive authentication failed")
    target = root / "restore.sqlite3"
    b.restore(b.unpack(raw, key)["data"], target)
    try:
        b.restore(data, target)
    except FileExistsError:
        pass
    else:
        raise AssertionError("Restore overwrote a database")
    store = b.Accounts(target)
    login = call("login", details)["token"]
    assert call("diary", dict(day="2026-12-01"), login)["body"] == note
    assert call("journal", {}, login)["state"] == state
    with closing(store.db()) as db:
        assert not db.execute("SELECT * FROM invites").fetchall()
    print(
        "PASS: offline queue, unchanged skip, retention, integrity, key mismatch, recovery, login and private data"
    )
