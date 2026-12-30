"""Local account store. The server session, never a client-supplied ID, owns each journal."""

from backend import signin
from datetime import date
import hashlib, json, os, re, secrets, sqlite3, threading, time
from pathlib import Path
from collections import defaultdict, deque
from contextlib import closing

HOME = Path(os.environ.get("LOCALAPPDATA", Path.home() / ".local/share")) / "Momentum"


class Failure(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def derive(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 600000)


def digest(token):
    return hashlib.sha256(token.encode()).digest()


def validate_buddy(value):
    # Match the browser's maxlength, including supplementary characters.
    if (
        not isinstance(value, str)
        or not value.strip()
        or re.search(r"[\x00-\x1f\x7f-\x9f\u061c\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ud800-\udfff\ufeff]", value)
        or len(value.encode("utf-16-le")) > 36
    ):
        raise Failure(400, "Invalid buddy name.")


def minimal_journal(state):
    """Allow only the fields the workout app actually uses."""

    def pick(obj, fields):
        if not isinstance(obj, dict):
            raise Failure(400, "Invalid journal entry.")
        return {
            k: obj[k]
            for k in fields.split()
            if k in obj and isinstance(obj[k], (str, int, float, bool))
        }

    result = dict(
        version=1,
        profile=pick(
            state["profile"],
            "name cat catStyle coat markings fur eyes scarf goal weekly mode model setup gear focus quiet theme pawPower musicLevel cueLevel restSeconds still awake",
        ),
        days={},
    )

    for key, limit in (("name", 50), ("firstName", 40), ("lastName", 40), ("nickname", 18)):
        if key not in state["profile"]:
            continue
        value = state["profile"][key]
        if (not isinstance(value, str) or
            re.search(r"[\x00-\x1f\x7f-\x9f\u061c\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ud800-\udfff\ufeff]", value) or
            len(value.encode("utf-16-le")) > 2 * limit):
            raise Failure(400, "Invalid profile name.")
        result["profile"][key] = value.strip()

    sizes = state["profile"].get("dumbbellKg")
    if isinstance(sizes, list) and len(sizes) <= 32 and all(
        type(n) in (int, float) and 0 < n <= 200 and round(n, 1) == n for n in sizes
    ):
        result["profile"]["dumbbellKg"] = sorted(set(sizes))
    cats = state["profile"].get("myCats")
    if "cat" in state["profile"]:
        validate_buddy(state["profile"]["cat"])
    if "myCats" in state["profile"]:
        if not isinstance(cats, list) or len(cats) > 8:
            raise Failure(400, "Invalid buddy list.")
        for cat in cats:
            validate_buddy(cat.get("cat") if isinstance(cat, dict) else None)
        result["profile"]["myCats"] = [
            pick(c, "cat catStyle coat markings fur eyes scarf")
            for c in cats
        ]

    for field, options in {
        "equipment": (
            "Freehand",
            "Dumbbells",
            "Chair",
            "Wall",
            "Counter",
            "Fixed step",
            "Treadmill",
            "Bike",
        ),
        "focuses": (
            "Balanced variety",
            "Leg day",
            "Core",
            "Arm workout",
            "More walking",
            "More cycling",
        ),
    }.items():
        values = state["profile"].get(field)
        if isinstance(values, list):
            result["profile"][field] = [v for v in options if v in values]

    def dates(obj):
        if not isinstance(obj, dict):
            raise Failure(400, "Invalid timeline.")
        return (
            (k, v)
            for k, v in obj.items()
            if re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", k)
        )

    if isinstance(state.get("personal"), dict):
        data = state["personal"]

        def rows(field, limit):
            values = data.get(field, [])
            return values[:limit] if isinstance(values, list) else []

        personal = {
            "enabled": data.get("enabled") is True,
            "tone": (
                data.get("tone")
                if data.get("tone") in ("Warm", "Playful", "Direct", "Calm")
                else "Warm"
            ),
            "notes": [
                s[:160] for s in rows("notes", 12) if isinstance(s, str) and s.strip()
            ],
            "tracks": [],
            "weekStart": "Sunday" if data.get("weekStart") == "Sunday" else "Monday",
            "energy": {
                k: v
                for k, v in dates(data.get("energy", {}))
                if v in ("Low", "Steady", "High")
            },
            "remind": (
                data.get("remind")
                if re.fullmatch(
                    r"(?:[01]\d|2[0-3]):[0-5]\d", str(data.get("remind", ""))
                )
                else ""
            ),
        }
        for t in rows("tracks", 16):
            if isinstance(t, dict) and isinstance(t.get("name"), str):
                personal["tracks"].append(
                    {
                        "name": t["name"][:64],
                        "target": (
                            t["target"]
                            if type(t.get("target")) is int and 0 <= t["target"] <= 365
                            else 0
                        ),
                        "hits": {
                            k: True for k, v in dates(t.get("hits", {})) if v is True
                        },
                    }
                )
        if isinstance(data.get("topics"), list):
            personal["topics"] = [
                key
                for key in ("check", "training", "habit", "recap")
                if key in data["topics"][:4]
            ]
        for flag in (
            "privacyReviewed",
            "chatContext",
            "history",
            "hideWeight",
            "weightReports",
            "habitReports",
            "energyReports",
        ):
            if type(data.get(flag)) is bool:
                personal[flag] = data[flag]
        result["personal"] = personal
    if "weights" in state:
        result["weights"] = {
            k: v
            for k, v in dates(state["weights"])
            if type(v) in (int, float) and 0 < v <= 999
        }
    for key, day in dates(state["days"]):
        item = pick(day, "effort preference extra recovery note touched source")
        item["plan"] = [
            pick(
                x,
                "id sets reps minutes tempo logged completedSets done kg part sideTwo unit",
            )
            for x in day.get("plan", [])
        ]
        if isinstance(day.get("resume"), dict):
            item["resume"] = pick(day["resume"], "stage index elapsed id set side restMs")
        item["sessions"] = [pick(x, "start work rest end") for x in day.get("sessions", [])]
        result["days"][key] = item
    return result


def diary(db, uid, data):
    day = data.get("day")
    try:
        if date.fromisoformat(day).isoformat() != day:
            raise ValueError()
    except (ValueError, TypeError):
        raise Failure(400, "Choose a calendar date.")
    op = data.get("op", "read")
    purpose = f"diary/{uid}/{day}".encode()
    if op in ("write", "delete"):
        db.execute("BEGIN IMMEDIATE")
    row = db.execute(
        "SELECT version,body FROM diary WHERE uid=? AND day=?", (uid, day)
    ).fetchone()
    version = row["version"] if row else ""
    # Keep revisions inside the same protected row so restores, deletion and
    # account isolation follow the existing diary lifecycle. Legacy versions
    # are URL-safe tokens without a dot, and their text is always literal.
    def versions():
        if not row:
            return []
        text = signin.unseal(row["body"], purpose)
        return json.loads(text) if version.startswith("v2.") else [text]

    if op == "read":
        pages = versions()
        days = [
            r[0]
            for r in db.execute(
                "SELECT day FROM diary WHERE uid=? ORDER BY day DESC", (uid,)
            )
        ]
        return dict(
            version=version,
            days=days,
            body=pages[0] if pages else "",
            history=pages[1:],
        )
    if op not in ("write", "delete"):
        raise Failure(400, "Unknown journal action.")
    if data.get("version") != version:
        raise Failure(
            409, "Another device changed this entry. Your draft is still here."
        )
    if op == "delete":
        db.execute("DELETE FROM diary WHERE uid=? AND day=?", (uid, day))
        return {"version": ""}
    body = data.get("body")
    if not isinstance(body, str) or not body.strip() or len(body) > 20000:
        raise Failure(
            400, "Enter up to 20,000 characters. Use Delete to remove an entry."
        )
    pages = versions()
    if pages and (data.get("checkpoint") is False or pages[0] == body):
        pages = pages[1:]
    version = "v2." + secrets.token_urlsafe(16)
    packed = json.dumps([body, *pages[:5]], ensure_ascii=False)
    db.execute(
        "INSERT OR REPLACE INTO diary(uid,day,version,body) VALUES (?,?,?,?)",
        (uid, day, version, signin.seal(packed, purpose)),
    )
    return {"version": version}


class Accounts:
    def __init__(self, path=None):
        self.path = Path(path or HOME / "family.sqlite3")
        self.path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.lock = threading.RLock()
        self.sessions = {}
        self.flows = {}
        self.pairs = {}
        self.attempts = defaultdict(deque)
        with closing(self.db()) as db, db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS users(
             id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE NOT NULL,
             owner INTEGER NOT NULL, salt BLOB NOT NULL, verifier BLOB NOT NULL,
             disabled INTEGER DEFAULT 0, revision INTEGER DEFAULT 0, journal TEXT);
            CREATE TABLE IF NOT EXISTS backup_removals(tag BLOB PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS diary(
                uid INTEGER NOT NULL REFERENCES users(id), day TEXT NOT NULL,
                version TEXT NOT NULL, body BLOB NOT NULL, PRIMARY KEY(uid,day));
            CREATE TABLE IF NOT EXISTS provider(id INTEGER PRIMARY KEY CHECK(id=1), client BLOB NOT NULL);
            CREATE TABLE IF NOT EXISTS identities(subject BLOB PRIMARY KEY, uid INTEGER UNIQUE NOT NULL REFERENCES users(id));
            CREATE TABLE IF NOT EXISTS requests_google(
             ref TEXT PRIMARY KEY, subject BLOB UNIQUE NOT NULL, name TEXT UNIQUE COLLATE NOCASE NOT NULL, expires INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS invites(code BLOB PRIMARY KEY, expires INTEGER NOT NULL);
            """)

            if "display" not in {
                r[1] for r in db.execute("PRAGMA table_info(requests_google)")
            }:
                db.execute("ALTER TABLE requests_google ADD COLUMN display BLOB")

    def db(self):
        conn = sqlite3.connect(self.path, timeout=10)
        conn.execute("PRAGMA trusted_schema=OFF")
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA secure_delete=ON")
        conn.row_factory = sqlite3.Row
        return conn

    def configured(self):
        with closing(self.db()) as db:
            return bool(db.execute("SELECT 1 FROM users LIMIT 1").fetchone())

    def auth(self, token, remote, peer):
        with self.lock:
            entry = self.sessions.get(token)
            if (
                entry
                and entry["expires"] > time.time()
                and entry["peer"] == peer
                and entry["remote"] == remote
            ):
                return entry
            raise Failure(401, "Please sign in again.")

    def revoke(self, uid=None, remote=False):
        with self.lock:
            for token, s in list(self.sessions.items()):
                if (uid is None or s["id"] == uid) and (not remote or s["remote"]):
                    self.sessions.pop(token)
            self.pairs.clear()
            self.flows.clear()

    def enter(self, action, data, peer, remote):
        name = str(data.get("name", "")).strip().lower()
        password = data.get("password")
        now = time.time()
        with self.lock, closing(self.db()) as db, db:
            attempts = self.attempts[peer]
            while attempts and attempts[0] < now - 300:
                attempts.popleft()
            if len(attempts) >= 8:
                raise Failure(429, "Too many attempts. Try again in five minutes.")
            attempts.append(now)
            if not isinstance(password, str) or len(password) > 256:
                raise Failure(400, "Invalid password.")
            if action in ("setup", "join"):
                if (
                    not re.fullmatch(r"[a-z0-9][a-z0-9._-]{2,31}", name)
                    or not 15 <= len(password) <= 256
                ):
                    raise Failure(
                        400,
                        "Use a username of 3 to 32 characters and a password of at least 15 characters.",
                    )
                db.execute("BEGIN IMMEDIATE")
                if db.execute(
                    "SELECT 1 FROM requests_google WHERE name=? AND expires>?",
                    (name, now),
                ).fetchone():
                    raise Failure(409, "Choose another username.")
                if action == "setup":
                    if remote or db.execute("SELECT 1 FROM users").fetchone():
                        raise Failure(403, "Owner setup is unavailable.")
                else:
                    code = digest(str(data.get("code", "")).strip())
                    if not db.execute(
                        "DELETE FROM invites WHERE code=? AND expires>?", (code, now)
                    ).rowcount:
                        raise Failure(403, "Invitation invalid or expired.")
                salt = secrets.token_bytes(16)
                try:
                    db.execute(
                        "INSERT INTO users(id,name,owner,salt,verifier) VALUES(?,?,?,?,?)",
                        (None if action == "setup" else secrets.randbits(52) + 2, name, int(action == "setup"), salt, derive(password, salt)),
                    )
                except sqlite3.IntegrityError:
                    raise Failure(409, "Choose another username.")
            user = db.execute(
                "SELECT id,name,owner,disabled,salt,verifier FROM users WHERE name=?",
                (name,),
            ).fetchone()
            if action == "login":
                check = derive(password, user["salt"] if user else bytes(16))
                if (
                    not user
                    or not secrets.compare_digest(check, user["verifier"])
                    or user["disabled"]
                ):
                    raise Failure(
                        401, "Sign-in failed. Check your details or contact the owner."
                    )
            attempts.clear()
            return self.issue(user, peer, remote)

    def issue(self, user, peer, remote, google=False):
        now = time.time()
        if not user or user["disabled"]:
            raise Failure(403, "This sign-in is unavailable.")
        token = secrets.token_urlsafe(32)
        self.sessions = {k: s for k, s in self.sessions.items() if s["expires"] > now}
        self.sessions[token] = dict(
            id=user["id"],
            name=user["name"],
            owner=bool(user["owner"]),
            google_until=now + 300 if google and not remote else 0,
            google_only=not bool(user["verifier"]),
            peer=peer,
            remote=remote,
            expires=now + 43200,
        )
        return {"token": token}

    def finish(self, data, token, peer, remote, redirect):
        with self.lock:
            flow = self.flows.pop(str(data.get("state", "")), None)
            if (
                not flow
                or flow["expires"] <= time.time()
                or token != flow["token"]
                or flow["peer"] != peer
                or flow["redirect"] != redirect
                or flow["remote"] != remote
            ):
                raise Failure(403, "Sign-in expired. Start again.")
        try:
            subject = signin.subject(flow, data["code"])
        except signin.SignInError as exc:
            raise Failure(403, str(exc)) from None
        except Exception:
            raise Failure(403, "Google sign-in could not be verified.")
        with self.lock, closing(self.db()) as db, db:
            if token:
                uid = self.auth(token, False, peer)["id"]
                try:
                    db.execute("INSERT INTO identities VALUES(?,?)", (subject, uid))
                    db.execute(
                        "DELETE FROM requests_google WHERE subject=? OR name=?",
                        (subject, self.sessions[token]["name"]),
                    )
                except sqlite3.IntegrityError:
                    raise Failure(409, "Account already linked. Unlink first.")
                return {"token": token}
            user = db.execute(
                "SELECT users.* FROM users JOIN identities ON users.id=identities.uid WHERE subject=?",
                (subject,),
            ).fetchone()
            if not user and not flow["signup"]:
                pending = db.execute(
                    "SELECT name,ref FROM requests_google WHERE subject=? AND expires>?",
                    (subject, time.time()),
                ).fetchone()
                if pending:
                    return {"pending": dict(pending)}
            if not user and flow["signup"]:
                display = flow.get("display", "")
                name = flow.get("join")
                db.execute("BEGIN IMMEDIATE")
                db.execute(
                    "DELETE FROM requests_google WHERE expires<=?", (time.time(),)
                )
                prior = db.execute(
                    "SELECT ref,name FROM requests_google WHERE subject=?", (subject,)
                ).fetchone()
                if prior:
                    return {"pending": dict(prior)}
                if not name:
                    base = re.sub("[^a-z0-9]+", ".", display.lower()).strip(".")[:25]
                    if len(base) < 3:
                        base = "member"
                    name = base
                    if db.execute(
                        "SELECT 1 FROM users WHERE name=? UNION SELECT 1 FROM requests_google WHERE name=?",
                        (name, name),
                    ).fetchone():
                        name = base + "." + secrets.token_hex(3)
                if db.execute(
                    "SELECT 1 FROM users WHERE name=? UNION SELECT 1 FROM requests_google WHERE name=?",
                    (name, name),
                ).fetchone():
                    raise Failure(
                        409,
                        "Choose another username or link Google from your existing account.",
                    )
                if (
                    db.execute("SELECT COUNT(*) FROM requests_google").fetchone()[0]
                    >= 20
                ):
                    raise Failure(
                        429, "Ask the owner to review pending requests first."
                    )
                ref = secrets.token_hex(5).upper()
                db.execute(
                    "INSERT INTO requests_google(ref,subject,name,expires,display) VALUES(?,?,?,?,?)",
                    (
                        ref,
                        subject,
                        name,
                        time.time() + 172800,
                        signin.seal("profile-v1:" + json.dumps({
                            "name": display,
                            "firstName": flow.get("firstName", ""),
                            "lastName": flow.get("lastName", ""),
                        }), subject) if display else None,
                    ),
                )
                return {"pending": {"name": name, "ref": ref}}
            if not user:
                raise Failure(
                    403,
                    "New here? Choose Sign up with Google. Existing members can link Google under Account after signing in with their password.",
                )
            return self.issue(user, peer, remote, google=True)

    def handle(self, action, data, token, remote, peer, *, phone_origin=None):
        if action == "status":
            with closing(self.db()) as db:
                return {
                    "configured": self.configured(),
                    "remote": remote,
                    "google": (not remote or bool(phone_origin))
                    and bool(db.execute("SELECT 1 FROM provider").fetchone()),
                }
        redirect = phone_origin if remote else signin.REDIRECT
        if (
            action.startswith("google-")
            and remote
            and (
                not phone_origin
                or action not in ("google-start", "google-join", "google-finish")
            )
        ):
            raise Failure(403, "Connect Google on the PC.")
        if action == "google-finish":
            return self.finish(data, token, peer, remote, redirect)
        if action in ("setup", "join", "login"):
            return self.enter(action, data, peer, remote)
        with self.lock, closing(self.db()) as db, db:
            now = time.time()
            if action == "redeem" and remote:
                attempts = self.attempts[("pair", peer)]
                while attempts and attempts[0] < now - 300:
                    attempts.popleft()
                if len(attempts) >= 8:
                    raise Failure(429, "Too many attempts. Try again in five minutes.")
                attempts.append(now)
                key = digest(str(data.get("code", "")).strip())
                pair = self.pairs.pop(key, None)
                if not pair or pair[1] <= now:
                    raise Failure(403, "Invalid or expired phone code.")
                attempts.clear()
                uid = self.auth(pair[0], False, pair[2])["id"]
                return self.issue(
                    db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone(),
                    peer,
                    True,
                )
            if action in (
                "google-start",
                "google-join",
                "google-link",
                "google-unlink",
                "google-config",
            ):
                if action not in ("google-start", "google-join"):
                    user = self.auth(token, False, peer)
                    row = db.execute(
                        "SELECT * FROM users WHERE id=?", (user["id"],)
                    ).fetchone()
                    attempts = self.attempts[peer]
                    while attempts and attempts[0] < now - 300:
                        attempts.popleft()
                    if len(attempts) >= 8:
                        raise Failure(429, "Try again in five minutes.")
                    attempts.append(now)
                    if not secrets.compare_digest(
                        derive(str(data.get("password", "")), row["salt"]),
                        row["verifier"],
                    ):
                        raise Failure(403, "Current password incorrect.")
                    attempts.clear()
                    if action == "google-config":
                        if (
                            not user["owner"]
                            or os.name != "nt"
                            or db.execute("SELECT 1 FROM provider").fetchone()
                        ):
                            raise Failure(
                                403, "Only the owner can set up Google once on Windows."
                            )
                        try:
                            client = signin.credentials(data["web"])
                        except Exception:
                            raise Failure(
                                400,
                                "Choose the Google web client JSON with the correct redirect address.",
                            )
                        db.execute(
                            "INSERT INTO provider VALUES(1,?)",
                            (signin.seal(json.dumps(client), b"google"),),
                        )
                        return {"ok": True}
                    if action == "google-unlink":
                        db.execute("DELETE FROM identities WHERE uid=?", (user["id"],))
                        self.revoke(user["id"])
                        return {"ok": True}
                cfg = db.execute("SELECT client FROM provider").fetchone()
                if not cfg:
                    raise Failure(400, "Set up Google first.")
                self.flows = {k: v for k, v in self.flows.items() if v["expires"] > now}
                if len(self.flows) >= 20:
                    raise Failure(429, "Try again later.")
                flow, result = signin.begin(
                    json.loads(signin.unseal(cfg[0], b"google")),
                    token if action == "google-link" else "",
                    redirect=redirect,
                    signup=action == "google-join",
                )
                flow.update(peer=peer, remote=remote)
                if action == "google-join" and data.get("name"):
                    name = str(data.get("name", "")).strip().lower()
                    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{2,31}", name):
                        raise Failure(
                            400,
                            "Use 3 to 32 letters, digits, dots, underscores or hyphens. Start with a letter or digit.",
                        )
                    flow["join"] = name
                self.flows[result["state"]] = flow
                return result
            s = self.auth(token, remote, peer)
            uid = s["id"]
            if action == "diary":
                return diary(db, uid, data)
            if action == "phone-code" and not remote:
                self.pairs = {
                    k: v for k, v in self.pairs.items() if v[1] > now and v[0] != token
                }
                code = secrets.token_hex(8)
                self.pairs[digest(code)] = (token, now + 120, peer)
                return {"code": code}
            if action == "logout-all":
                self.revoke(uid)
                return {"ok": True}
            if action == "logout":
                self.sessions.pop(token, None)
                return {"ok": True}
            if action == "password":
                row = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
                password = data.get("password", "")
                if not isinstance(password, str) or not 15 <= len(password) <= 256:
                    raise Failure(400, "Choose a password of 15 to 256 characters.")
                if not row["verifier"]:
                    if remote or not s["google_only"] or s["google_until"] <= now:
                        raise Failure(
                            403,
                            "Sign in again with Google on the PC and set your first password within five minutes.",
                        )
                elif not secrets.compare_digest(
                    derive(str(data.get("old", "")), row["salt"]), row["verifier"]
                ):
                    raise Failure(403, "Current password incorrect.")
                salt = secrets.token_bytes(16)
                db.execute(
                    "UPDATE users SET salt=?,verifier=? WHERE id=?",
                    (salt, derive(password, salt), uid),
                )
                self.revoke(uid)
                return {"ok": True}
            if action == "journal":
                if "state" in data:
                    state = data["state"]
                    if (
                        not isinstance(state, dict)
                        or state.get("version") != 1
                        or not isinstance(state.get("days"), dict)
                        or not isinstance(state.get("profile"), dict)
                    ):
                        raise Failure(400, "Invalid journal.")
                    rev = data.get("revision")
                    if (
                        not isinstance(rev, int)
                        or not db.execute(
                            "UPDATE users SET journal=?,revision=revision+1 WHERE id=? AND revision=?",
                            (
                                signin.seal(
                                    json.dumps(minimal_journal(state), allow_nan=False),
                                    str(uid).encode(),
                                ),
                                uid,
                                rev,
                            ),
                        ).rowcount
                    ):
                        raise Failure(
                            409,
                            "Changes were saved on another device. Export your unsaved copy before reloading.",
                        )
                    return {"revision": rev + 1}
                row = db.execute(
                    "SELECT revision,journal FROM users WHERE id=?", (uid,)
                ).fetchone()
                result = dict(
                    name=s["name"],
                    owner=s["owner"],
                    googleOnly=s["google_only"],
                    google=not remote
                    and bool(db.execute("SELECT 1 FROM provider").fetchone()),
                    linked=not remote
                    and bool(
                        db.execute(
                            "SELECT 1 FROM identities WHERE uid=?", (uid,)
                        ).fetchone()
                    ),
                    remote=remote,
                    revision=row["revision"],
                    expires=s["expires"],
                )
                if s["owner"] and not remote and self.path == HOME / "family.sqlite3":
                    try:
                        status = json.loads(
                            (
                                HOME.parent / "MomentumRecovery" / "status.json"
                            ).read_bytes()
                        )
                        result["checkpoint"] = {
                            "utc": str(status["utc"])[:15],
                            "verified": str(status.get("result", "")).startswith(
                                "Verified "
                            ),
                            "error": "error" in status,
                        }
                    except (OSError, ValueError, KeyError, TypeError):
                        pass
                if row["revision"] != data.get("revision"):
                    result["state"] = json.loads(
                        signin.unseal(row["journal"] or "null", str(uid).encode())
                    )
                return result
            if not s["owner"] or remote:
                raise Failure(403, "Only the owner on the PC can manage access.")
            if action == "invite":
                code = secrets.token_urlsafe(15)
                db.execute("DELETE FROM invites WHERE expires<=?", (time.time(),))
                db.execute(
                    "INSERT INTO invites VALUES(?,?)",
                    (digest(code), time.time() + 86400),
                )
                return {"code": code}
            if action == "cancel-invites":
                db.execute("DELETE FROM invites")
                return {"ok": True}
            if action == "review-google":
                db.execute("BEGIN IMMEDIATE")
                req = db.execute(
                    "SELECT * FROM requests_google WHERE ref=? AND expires>?",
                    (data.get("ref"), now),
                ).fetchone()
                if not req or type(data.get("approve")) is not bool:
                    raise Failure(409, "Request expired or already reviewed.")
                if data["approve"]:
                    try:
                        # Empty verifier cannot match any password hash.
                        new = db.execute(
                            "INSERT INTO users(id,name,owner,salt,verifier) VALUES(?,?,0,?,?)",
                            (secrets.randbits(52) + 2, req["name"], secrets.token_bytes(16), b""),
                        )
                        if req["display"]:
                            display = signin.unseal(req["display"], req["subject"])
                            profile = (json.loads(display[len("profile-v1:"):])
                                       if display.startswith("profile-v1:{") else {"name": display})
                            initial = dict(version=1, profile=profile, days={})
                            db.execute(
                                "UPDATE users SET journal=?,revision=1 WHERE id=?",
                                (
                                    signin.seal(
                                        json.dumps(initial), str(new.lastrowid).encode()
                                    ),
                                    new.lastrowid,
                                ),
                            )
                        db.execute(
                            "INSERT INTO identities VALUES(?,?)",
                            (req["subject"], new.lastrowid),
                        )
                    except sqlite3.IntegrityError:
                        raise Failure(
                            409, "This username or Google identity is already in use."
                        )
                db.execute("DELETE FROM requests_google WHERE ref=?", (req["ref"],))
                return {"ok": True}
            if action == "members":
                db.execute("DELETE FROM requests_google WHERE expires<=?", (now,))
                return {
                    "pending": [
                        dict(r)
                        for r in db.execute(
                            "SELECT ref,name FROM requests_google ORDER BY expires"
                        )
                    ],
                    "members": [
                        dict(r)
                        for r in db.execute(
                            "SELECT id,name,disabled FROM users WHERE owner=0 ORDER BY name"
                        )
                    ],
                }
            if action == "delete-member":
                db.execute("BEGIN IMMEDIATE")
                name = data.get("name")
                if (not isinstance(name, str) or data.get("confirm") != name
                        or type(data.get("id")) is not int):
                    raise Failure(400, "Type the member’s username to confirm.")
                row = db.execute(
                    "SELECT id FROM users WHERE owner=0 AND id=? AND name=? COLLATE BINARY",
                    (data["id"], name),
                ).fetchone()
                if not row:
                    raise Failure(409, "Member changed. Refresh and try again.")
                target = row["id"]
                db.execute("INSERT OR IGNORE INTO backup_removals VALUES(?)",
                           (digest(f"{target}/{name}"),))
                db.execute("DELETE FROM requests_google WHERE name=? OR subject IN "
                           "(SELECT subject FROM identities WHERE uid=?)", (name, target))
                db.execute("DELETE FROM identities WHERE uid=?", (target,))
                db.execute("DELETE FROM diary WHERE uid=?", (target,))
                db.execute("DELETE FROM users WHERE id=? AND owner=0", (target,))
                self.revoke(target)
                return {"ok": True}
            if action == "access":
                row = db.execute(
                    "SELECT id FROM users WHERE name=? AND owner=0", (data.get("name"),)
                ).fetchone()
                if not row:
                    raise Failure(404, "Unknown member.")
                db.execute(
                    "UPDATE users SET disabled=? WHERE id=?",
                    (int(bool(data.get("disabled"))), row["id"]),
                )
                self.revoke(row["id"])
                return {"ok": True}
            raise Failure(404, "Unknown action.")
