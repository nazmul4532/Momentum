"""Google OIDC. Use the subject digest for identity and a profile name for signup."""

import base64, hashlib, json, os, re, secrets, time
from urllib.parse import urlencode

REDIRECT = "http://127.0.0.1:8765/"


def seal(value, purpose):
    if os.name != "nt":
        return value
    import win32crypt

    return win32crypt.CryptProtectData(
        value.encode(), "Momentum", purpose, None, None, 1
    )


def unseal(value, purpose):
    if isinstance(value, str):
        return value
    import win32crypt

    return win32crypt.CryptUnprotectData(value, purpose, None, None, 1)[1].decode()


def credentials(data):
    client = data.get("client_id", "")
    secret = data.get("client_secret", "")
    if (
        not re.fullmatch(r"[a-zA-Z0-9_-]{5,180}\.apps\.googleusercontent\.com", client)
        or not re.fullmatch("[a-zA-Z0-9_-]{10,256}", secret)
        or REDIRECT not in data.get("redirect_uris", [])
    ):
        raise ValueError("Invalid web application credentials")
    return {"client_id": client, "client_secret": secret}


def begin(client, token, *, redirect=REDIRECT, signup=False):
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    nonce = secrets.token_urlsafe(32)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )
    flow = dict(
        redirect=redirect,
        signup=signup,
        verifier=verifier,
        nonce=nonce,
        expires=time.time() + 300,
        token=token,
        client=client,
    )
    url = "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode(
        dict(
            client_id=client["client_id"],
            redirect_uri=redirect,
            response_type="code",
            scope="openid profile" if signup else "openid",
            state=state,
            nonce=nonce,
            code_challenge=challenge,
            code_challenge_method="S256",
            prompt="select_account",
        )
    )
    return flow, dict(state=state, url=url)


class SignInError(ValueError):
    """Fixed messages suitable for display. Never include provider responses."""


def subject(flow, code):
    import requests
    from google.auth import exceptions

    try:
        return _verified_subject(flow, code)
    except requests.HTTPError as exc:
        if exc.response is not None and exc.response.status_code in (400, 401):
            raise SignInError(
                "Google rejected the sign-in code or client. Start again and select your account promptly."
            ) from None
        raise SignInError(
            "Google sign-in is temporarily unavailable. Try again later."
        ) from None
    except (requests.RequestException, exceptions.TransportError):
        raise SignInError(
            "Could not reach Google for verification. Check your connection and retry."
        ) from None
    except exceptions.InvalidValue as exc:
        if str(exc).startswith(("Token used too early", "Token expired")):
            raise SignInError(
                "Check Windows Date and time, select Sync now, then retry Google sign-in."
            ) from None
        raise


def _verified_subject(flow, code):
    import requests
    from google.oauth2 import id_token
    from google.auth.transport.requests import Request

    client = flow["client"]
    with requests.Session() as session:
        session.trust_env = False
        r = session.post(
            "https://oauth2.googleapis.com/token",
            data=dict(
                **client,
                code=code,
                code_verifier=flow["verifier"],
                redirect_uri=flow.get("redirect", REDIRECT),
                grant_type="authorization_code"
            ),
            timeout=10,
            allow_redirects=False,
        )
        r.raise_for_status()
        request = Request(session)

        def fetch(*args, **kwargs):
            kwargs["timeout"] = 10
            return request(*args, **kwargs)

        claims = id_token.verify_oauth2_token(
            r.json()["id_token"], fetch, client["client_id"], clock_skew_in_seconds=15
        )
        # google-auth applies clock skew to both bounds. Keep expiry strict.
        if claims["exp"] <= time.time():
            raise SignInError(
                "Google sign-in expired. Check Windows time and start again."
            )
        if (
            not secrets.compare_digest(claims.get("nonce", ""), flow["nonce"])
            or claims.get("azp", client["client_id"]) != client["client_id"]
            or not claims.get("sub")
        ):
            raise ValueError("Invalid identity")
        if flow.get("signup"):
            profile = claims
            access = r.json().get("access_token")
            if not claims.get("name") and access:
                info = session.get(
                    "https://openidconnect.googleapis.com/v1/userinfo",
                    headers={"Authorization": "Bearer " + access},
                    timeout=10,
                    allow_redirects=False,
                )
                info.raise_for_status()
                profile = info.json()
                if profile.get("sub") != claims["sub"]:
                    raise ValueError("Profile identity mismatch")
            name = profile.get("name") or profile.get("given_name")
            if isinstance(name, str) and "@" not in name:
                flow["display"] = " ".join(name.split())[:50]
                for src, dst in (("given_name", "firstName"), ("family_name", "lastName")):
                    part = profile.get(src)
                    if isinstance(part, str) and "@" not in part:
                        flow[dst] = " ".join(part.split())[:40]
        return hashlib.sha256(("google:" + claims["sub"]).encode()).digest()
