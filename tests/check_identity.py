"""Temporary accounts and synthetic Google identities. No network requests."""

import os, sys, tempfile, secrets
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.accounts import Accounts, Failure
from backend import signin

with tempfile.TemporaryDirectory() as folder:
    a = Accounts(Path(folder) / "check.db")

    def act(action, data=None, t="", status=200):
        try:
            result = a.handle(action, data or {}, t, False, "127.0.0.1")
        except Failure as e:
            assert e.status == status, (action, e.status, status)
            return
        assert status == 200, action
        return result

    pw = secrets.token_urlsafe(20)
    owner = act("setup", dict(name="owner", password=pw))["token"]
    family = act(
        "join", dict(name="family", password=pw, code=act("invite", t=owner)["code"])
    )["token"]
    state = dict(
        version=1,
        days={
            "2026-12-01": dict(
                note="private-sample",
                plan=[],
                sessions=[dict(work=1800, start=100, rest=600)],
                unknown="discard",
            )
        },
        profile=dict(
            cat="O'Miso & <Kit>",
            dumbbellKg=[5, 2.5, 5],
            catStyle="Headband",
            coat="Midnight",
            myCats=[
                dict(
                    cat="Pip",
                    catStyle="Detailed",
                    fur="Fluffy",
                    coat="Silver",
                    eyes="Green",
                    scarf="Teal",
                    markings="Tabby",
                    junk="discard",
                )
            ],
            pawPower=False,
            email="discard",
            equipment=["Freehand", "Dumbbells", "discard"],
            focuses=["Core", "Arm workout", "discard"],
        ),
        personal=dict(hideWeight=True, weekStart="Sunday"),
        weights={"2026-12-01":71.2},
        messages=["discard"],
    )
    for bad in ["x" * 19, "🐈" * 10, "A\u202eB", "\ud800", {}, " "]:
        for profile in [dict(cat=bad), dict(myCats=[dict(cat=bad)])]:
            act("journal", dict(state=dict(state, profile=profile), revision=0), family, 400)
    act("journal", dict(state=state, revision=0), family)
    assert "O'Miso" not in str(act("journal", t=owner))
    result = act("journal", t=family)["state"]
    assert (
        "discard" not in str(result)
        and result["personal"]["weekStart"] == "Sunday"
        and result["personal"]["hideWeight"] is True
        and result["weights"]["2026-12-01"] == 71.2
        and result["profile"]["cat"] == "O'Miso & <Kit>"
        and result["profile"]["myCats"][0]["markings"] == "Tabby"
        and result["profile"]["catStyle"] == "Headband"
        and result["profile"]["myCats"][0]["catStyle"] == "Detailed"
        and result["profile"]["dumbbellKg"] == [2.5, 5]
        and result["profile"]["coat"] == "Midnight"
        and result["profile"]["pawPower"] is False
        and result["profile"]["equipment"] == ["Freehand", "Dumbbells"]
        and result["profile"]["focuses"] == ["Core", "Arm workout"]
        and result["days"]["2026-12-01"]["sessions"][0]["start"] == 100
    )
    if os.name == "nt":
        assert b"private-sample" not in a.path.read_bytes()
        client = dict(
            client_id="sample.apps.googleusercontent.com",
            client_secret="sample-test-secret",
            redirect_uris=[signin.REDIRECT],
        )
        act("google-config", dict(password=pw, web=client), family, 403)
        act("google-config", dict(password=pw, web=client), owner)
        assert b"sample-test-secret" not in a.path.read_bytes()
        act("google-link", dict(password="wrong"), family, 403)
        link = act("google-link", dict(password=pw), family)
        q = parse_qs(urlparse(link["url"]).query)
        assert q["scope"] == ["openid"] and q["code_challenge_method"] == ["S256"]
        with patch("requests.Session.post") as post, patch(
            "google.oauth2.id_token.verify_oauth2_token"
        ) as verify:
            post.return_value.json.return_value = {"id_token": "synthetic"}

            def finish(flow, token="", status=200, valid=True):
                nonce = parse_qs(urlparse(flow["url"]).query)["nonce"][0]
                verify.return_value = dict(
                    sub="abc", exp=4102444800, nonce=nonce if valid else "wrong"
                )
                return act(
                    "google-finish",
                    dict(code="mock", state=flow["state"]),
                    token,
                    status,
                )

            finish(link, family)
            finish(link, family, 403)
            finish(act("google-link", dict(password=pw), owner), owner, 409)
            finish(act("google-start"), status=403, valid=False)
            google = finish(act("google-start"))["token"]
            assert act("journal", t=google)["state"] == result
            assert act("journal", t=owner)["state"] is None
            act("google-unlink", dict(password=pw), family)
            act("journal", t=google, status=401)
            finish(act("google-start"), status=403)
            req = finish(act("google-join", dict(name="newmember")))["pending"]
            assert "ref" in req and "subject" not in req
            assert finish(act("google-start")) == {"pending": req}
            assert act("members", t=owner)["pending"] == [req]
            decision = dict(ref=req["ref"], approve=True)
            act("review-google", decision, owner)
            act("review-google", decision, owner, 409)
            member = finish(act("google-start"))["token"]
            member_state = act("journal", t=member)
            assert (
                member_state["googleOnly"]
                and not member_state["owner"]
                and member_state["state"] is None
            )
            act("members", t=member, status=403)
            act("review-google", decision, member, 403)
            act("login", dict(name="newmember", password=pw), status=401)
            newpw = secrets.token_urlsafe(25)
            a.sessions[member]["google_until"] = 0
            act("password", dict(password=newpw), member, 403)
            member = finish(act("google-start"))["token"]
            act("password", dict(password=newpw), member)
            act("journal", t=member, status=401)
            by_password = act("login", dict(name="newmember", password=newpw))["token"]
            member = finish(act("google-start"))["token"]
            assert a.sessions[member]["id"] == a.sessions[by_password]["id"]
            assert not act("journal", t=member)["googleOnly"]
            act("password", dict(password=pw), member, 403)
            assert (
                newpw.encode() not in a.path.read_bytes()
                and pw.encode() not in a.path.read_bytes()
            )
            act("access", dict(name="newmember", disabled=True), owner)
            act("journal", t=member, status=401)
            finish(act("google-start"), status=403)
            origin = "https://test.example.ts.net:8766/"

            def phone(action, data=None, token=""):
                return a.handle(
                    action, data or {}, token, True, "100.77.88.99", phone_origin=origin
                )

            def phone_flow(action):
                start = phone(action)
                params = parse_qs(urlparse(start["url"]).query)
                assert params["redirect_uri"] == [origin]
                assert params["scope"] == [
                    "openid profile" if action == "google-join" else "openid"
                ]
                verify.return_value = dict(
                    sub="phone-test",
                    name="Newmember", given_name="New", family_name="Member",
                    exp=4102444800,
                    nonce=params["nonce"][0],
                )
                return dict(code="mock", state=start["state"])

            assert phone("status")["google"]
            act("google-finish", phone_flow("google-join"), status=403)
            registration = phone_flow("google-join")
            req = phone("google-finish", registration)["pending"]
            assert post.call_args.kwargs["data"]["redirect_uri"] == origin
            assert req["name"].startswith("newmember.") and "token" not in req
            assert phone("google-finish", phone_flow("google-start"))["pending"] == req
            act("review-google", dict(ref=req["ref"], approve=True), owner)
            signed = phone("google-finish", phone_flow("google-start"))["token"]
            record = phone("journal", token=signed)
            assert record["remote"] and not record["owner"]
            assert record["state"]["profile"] == {"name": "Newmember", "firstName":"New", "lastName":"Member"}
            assert a.sessions[signed]["google_until"] == 0
            act("journal", t=signed, status=401)
            assert b"Newmember" not in a.path.read_bytes()
            print(
                "PASS: Google mobile signup, name collision, approval, redirect and session isolation"
            )
            print("PASS: Google request, owner approval, private account and disable")
print(
    "PASS: minimal journal, Windows encryption and simulated Google link, isolation, nonce, replay and unlink checks"
)


if os.name == "nt":
    import json, time, datetime
    from google.auth import jwt, crypt
    from cryptography import x509
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.hazmat.primitives import serialization, hashes

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = serialization.Encoding.PEM
    name = x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME, "test")])
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(42)
        .not_valid_before(now)
        .not_valid_after(now + datetime.timedelta(hours=1))
        .sign(key, hashes.SHA256())
    )
    signer = crypt.RSASigner.from_string(
        key.private_bytes(
            pem, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
        ),
        key_id="test",
    )
    flow, _ = signin.begin(client, "")
    stamp = int(time.time())
    claims = dict(
        iss="https://accounts.google.com",
        sub="sample",
        aud=client["client_id"],
        iat=stamp,
        exp=stamp + 300,
        nonce=flow["nonce"],
    )
    with patch("requests.Session.post") as post, patch(
        "google.auth.transport.requests.Request.__call__"
    ) as get:
        get.return_value.status = 200
        get.return_value.data = json.dumps(
            {"test": cert.public_bytes(pem).decode()}
        ).encode()
        post.return_value.json.return_value = {
            "id_token": jwt.encode(signer, claims).decode()
        }
        assert signin.subject(flow, "sample")
        post.return_value.json.return_value = {
            "id_token": jwt.encode(signer, dict(claims, iat=stamp + 5)).decode()
        }
        assert signin.subject(flow, "sample")
        for changes in (dict(iat=stamp + 90), dict(iat=stamp - 60, exp=stamp - 2)):
            post.return_value.json.return_value = {
                "id_token": jwt.encode(signer, dict(claims, **changes)).decode()
            }
            try:
                signin.subject(flow, "sample")
            except signin.SignInError:
                pass
            else:
                raise AssertionError("Invalid token time accepted")
        print(
            "PASS: allow five-second clock drift, reject large drift and expired tokens"
        )
        post.return_value.json.return_value = {
            "id_token": jwt.encode(signer, dict(claims, aud="other")).decode()
        }
        try:
            signin.subject(flow, "sample")
        except ValueError:
            pass
        else:
            raise AssertionError("Wrong audience accepted")
    print("PASS: signed synthetic ID token with local certificate, audience rejection")
