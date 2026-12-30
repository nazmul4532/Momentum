"""Isolated HTTP, identity, journal and phone access tests."""

import ssl
from datetime import datetime, timedelta, timezone
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
import ipaddress, json, sys, tempfile, secrets, threading
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend import server


def loopback_tls(folder):
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "localhost")])
    now = datetime.now(timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .issuer_name(name)
        .subject_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - timedelta(minutes=1))
        .not_valid_after(now + timedelta(hours=1))
        .add_extension(
            x509.SubjectAlternativeName(
                [x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]
            ),
            critical=False,
        )
        .sign(key, hashes.SHA256())
    )
    pem = cert.public_bytes(serialization.Encoding.PEM)
    path = Path(folder) / "temporary.pem"
    path.write_bytes(
        key.private_bytes(
            serialization.Encoding.PEM,
            serialization.PrivateFormat.PKCS8,
            serialization.NoEncryption(),
        )
        + pem
    )
    listener = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    listener.load_cert_chain(path)
    return listener, ssl.create_default_context(cadata=pem.decode("ascii"))


with tempfile.TemporaryDirectory() as temp:
    listener, client = loopback_tls(temp)
    store = server.Handler.accounts = server.Accounts(Path(temp) / "test.db")
    http = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=http.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:" + str(http.server_port)

    def send(
        action,
        body=None,
        token="",
        url=base,
        expected=200,
        origin=None,
        media="application/json",
    ):
        req = Request(
            url + "/api/" + action,
            data=json.dumps(body or {}).encode(),
            headers={
                "Content-Type": media,
                "Origin": origin or url,
                "Authorization": "Bearer " + token,
            },
        )
        try:
            with urlopen(
                req, context=client if url.startswith("https:") else None
            ) as response:
                assert expected == response.status, (action, response.status)
                return json.load(response)
        except HTTPError as e:
            assert expected == e.code, (action, e.code, expected)

    def auth(action, *args, **kwargs):
        return send("account/" + action, *args, **kwargs)

    try:
        for route in (
            "/",
            "/app.js",
            "/terms.mjs",
            "/help.js",
            "/auth.js",
            "/style.css",
            "/app.webmanifest",
            "/worker.js",
            "/app192.png",
            "/app512.png",
        ):
            with urlopen(base + route) as r:
                assert len(r.read()) > 100
                assert r.headers["X-Content-Type-Options"] == "nosniff"
                assert "script-src 'self'" in r.headers["Content-Security-Policy"]
                assert r.headers["Cache-Control"] == "no-store"
        assert server.ASSETS == {
            p.name
            for p in server.ROOT.iterdir()
            if p.suffix
            in {".html", ".css", ".js", ".mjs", ".mp3", ".wav", ".svg", ".png", ".webmanifest", ".woff2"}
            or p.name == "OFL.md"
        }
        assert all("/" not in name and name[0] != "." for name in server.ASSETS)
        send("coach", expected=401)
        send("coach", origin="https://example.org", expected=403)
        auth("journal", media="text/plain", expected=415)
        auth("journal", expected=401)
        owner_details = dict(name="owner", password=secrets.token_urlsafe(24))
        token = auth("setup", owner_details)["token"]
        auth("setup", owner_details, expected=403)
        if sys.platform == "win32":
            from desktop import Runtime

            runtime = server.Handler.runtime = Runtime(Path(temp))
            send("ai-control", {"paused": 1}, token, expected=400)
            assert send("ai-control", {"paused": True}, token)["paused"]
            assert Runtime(Path(temp)).paused
            for path in ("chat", "coach", "week"):
                send(path, {}, token, expected=503)
            try:
                runtime.start()
                raise AssertionError("Paused runtime started")
            except server.Failure:
                pass
            assert not send("ai-control", {"paused": False}, token)["paused"]
            assert not Runtime(Path(temp)).paused and not runtime.job
            server.Handler.runtime = None
        send("coach", dict(model="test:cloud", prompt="hi"), token, expected=400)
        owner_data = dict(
            version=1,
            profile={"name": "O'Neil & <family>"},
            days={},
            weights={"2026-01-01": 71},
            personal=dict(
                weekStart="Sunday",
                enabled=True,
                weightReports=True,
                habitReports=False,
                energyReports=False,
                history=True,
                tone="Calm",
                notes=["likes examples"],
                remind="07:45",
                chatContext=False,
                privacyReviewed=True,
                topics=["training", "habit"],
                energy={"2026-01-01": "Steady"},
                tracks=[dict(name="Read", target=7, hits={"2026-01-01": True})],
            ),
        )
        auth("journal", dict(revision=0, state=owner_data), token)
        auth("journal", dict(revision=0, state=owner_data), token, expected=409)
        code = auth("invite", {}, token)["code"]
        details = dict(name="member", password=secrets.token_urlsafe(24), code=code)
        with patch(
            "backend.sharing.addresses", return_value=["127.0.0.1"]
        ), patch.object(server, "TAIL_RANGE", ipaddress.ip_network("127.0.0.0/8")):
            send("share", {}, token, expected=404)
            with patch("backend.sharing.phone_context", side_effect=ValueError()):
                send("share-https", {}, token, expected=400)
            assert not send("sharing", {}, token)["active"]
            with patch(
                "backend.sharing.phone_context", return_value=("127.0.0.1", listener)
            ):
                info = send("share-https", {}, token)
            assert info["url"].startswith("https://")
            phone = info["url"].rstrip("/")
            assert "#" not in phone
            auth("journal", {}, token, phone, 401)
            pair = auth("phone-code", {}, token)
            first = auth("redeem", pair, url=phone)["token"]
            assert auth("journal", {}, first, phone)["state"] == owner_data
            auth("redeem", pair, url=phone, expected=403)
            auth("phone-code", {}, first, phone, 403)
            send("account/google-config", {}, first, phone, 403)
            send("share-https", {}, first, phone, 403)
            send("ai-control", {"paused": False}, first, phone, 403)
            mobile = auth("join", details, url=phone)["token"]
            day = "2026-12-29"
            entry = dict(
                day=day, op="write", version="", body="private reflection 🌙" * 400
            )
            v = auth("diary", entry, token)["version"]
            assert auth("diary", dict(day=day), first, phone)["body"] == entry["body"]
            assert auth("diary", dict(day=day, uid=1), mobile, phone)["days"] == []
            auth("diary", dict(day=day, op="delete", version=v), mobile, phone, 409)
            auth("diary", dict(entry, body="family words"), mobile, phone)
            auth("diary", entry, first, phone, 409)
            assert auth("diary", dict(day=day), token)["body"] == entry["body"]
            stale = v
            for i in range(7):
                v = auth("diary", dict(entry, version=v, body=str(i)), token)["version"]
            v = auth("diary", dict(entry, version=v, body="final", checkpoint=False), token)["version"]
            assert auth("diary", dict(day=day), first, phone)["history"] == ["5","4","3","2","1"]
            assert auth("diary", dict(day=day), mobile, phone)["history"] == []
            auth("diary", dict(entry, version=stale), first, phone, 409)
            auth("diary", dict(day=day, op="delete", version=v), first, phone)
            assert auth("diary", dict(day=day), token)["history"] == []
            assert auth("diary", dict(day=day), token)["days"] == []
            assert auth("diary", dict(day=day), mobile, phone)["body"] == "family words"
            auth("diary", dict(day="invalid"), token, expected=400)
            auth("join", dict(details, name="different"), url=phone, expected=403)
            assert auth("journal", {"id": 1}, mobile, phone)["state"] is None
            auth(
                "journal",
                dict(state=dict(version=1, profile={}, days={}), revision=0, id=1),
                mobile,
                phone,
            )
            for action in (
                "share-https",
                "sharing",
                "stop-share",
                "sleep",
                "ai-control",
                "quit",
                "lock",
                "account/invite",
                "account/members",
            ):
                send(action, {}, mobile, phone, 403)
            assert auth("journal", {}, token)["state"] == owner_data
            auth("access", {"name": "member", "disabled": True}, token)
            auth("journal", {}, mobile, phone, 401)
            auth("login", details, url=phone, expected=401)
            auth("access", {"name": "member", "disabled": False}, token)
            mobile = auth("login", details, url=phone)["token"]
            send("stop-share", {}, token)
            assert mobile not in store.sessions
        auth("logout", {}, token)
        auth("journal", {}, token, expected=401)
        again = server.Accounts(store.path)
        token = again.enter("login", owner_details, "127.0.0.1", False)["token"]
        assert (
            again.handle("journal", {}, token, False, "127.0.0.1")["state"]
            == owner_data
        )
        print(
            "PASS: sign-in, isolation, ownership, invitations, revision checks, revocation and restart"
        )
    finally:
        server.Handler.share.stop()
        http.shutdown()
        http.server_close()
