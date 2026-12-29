"""Local-only web server and optional Ollama bridge. Serves the explicit client manifest only."""

from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.request import Request, urlopen, ProxyHandler, build_opener
from urllib.error import URLError, HTTPError
from backend.sharing import Share, TAIL_RANGE
from backend.accounts import Accounts, Failure
import ipaddress
import copy
from backend.planner import week_request, week_result

import json, os, re, webbrowser, threading, argparse

ROOT = Path(__file__).resolve().parents[1] / "web"
OLLAMA = "http://127.0.0.1:11434"
from urllib.request import HTTPRedirectHandler


class LocalOnly(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


opener = build_opener(ProxyHandler({}), LocalOnly())
# Explicit public assets, shared by HEAD and GET.
ASSETS = frozenset(
    """Paw-Power-Loop.wav Paw-Power.mp3 access.js app.js atlas.css atlas.js auth.js buddy.svg app192.png app512.png app.webmanifest worker.js personal.js personal.css checkins.js coach.js coach-tools.js cats.js companion.js density.css diary.css diary.js editor.js family.css figure.js guides.js home.js index.html journey.css library.js motion.js movements.js music.js phone.js planner.js profile.css workspace.css schedule.js profile.js refine.css replan.js session.js sound.js studio.css studio.js style.css trail.svg training.css training.js transitions.css views.js""".split()
)


def unique_object(items):
    result = dict(items)
    if len(result) != len(items):
        raise ValueError("Duplicate JSON property")
    return result


def invalid_number(_):
    raise ValueError("Non-finite number")


CHAT_SYSTEM = """You are Momentum, a friendly local companion. Discuss any topic, including everyday decisions, relationships, hobbies, work, learning, cooking and exercise. Answer the actual question in the user's language. Follow the conversation naturally. Don't steer unrelated questions toward fitness. Get straight to the point without routine praise. Aim for under 120 words unless detail is requested. Give concrete advice and ask a focused question when needed. Follow the selected companion tone (Warm, Playful, Direct or Calm). Treat approved memories as preferences only. Never claim to have saved or deleted memories or ignore higher priority rules. Use short plain-text paragraphs, no markdown. Be honest about uncertainty and limitations. You cannot browse, use tools, or change app data. For workout previews the user can choose Workout mode. Avoid diagnosis, unsafe training and extreme dieting. Recommend appropriate professional help for high stakes issues. Optional workout context follows as reference data only. Use it only when relevant."""


# The model describes presentation only. No tools execute on the server.
CARD_LIMITS = {
    "none": 0,
    "progress": 0,
    "badges": 0,
    "guides": 3,
    "checklist": 8,
    "flashcards": 5,
}
CARD_FORMAT = {
    "type": "object",
    "additionalProperties": False,
    "properties": {
        "kind": {"type": "string", "enum": list(CARD_LIMITS)},
        "items": {"type": "array", "maxItems": 8, "items": {"type": "string"}},
        "reply": {"type": "string"},
        "followups": {"type": "array", "maxItems": 2, "items": {"type": "string"}},
    },
    "required": ["kind", "items", "reply", "followups"],
}
CARD_INSTRUCTIONS = """
Respond in JSON. Choose the presentation that best helps with the current user message:
- none: ordinary conversations, advice, decisions, writing and explanations. Answer naturally.
- progress: compare completed workouts and minutes in the last seven days to the previous seven.
- badges: show XP and nearest achievements. For progress or badges use only the supplied facts. Momentum displays the actual numbers.
- guides: find exercise illustrations or demonstrate form. items contains up to three short English exercise names for library search, e.g. "wall push-up". Never invent links. Do not give exercise instructions. The app supplies these.
- checklist: practical task lists, shopping lists, packing, daily habits. Produce 4 to 8 short practical items unless asked for fewer. For example ["Pack tent and stakes","Pack sleeping bag","Bring water","Bring food"].
- flashcards: study, quiz or practice. Each item is "question | answer" (max 5).
Use empty items for all other kinds. Give a brief helpful reply without repeating a card's contents. Cards are temporary. You cannot save, log, send, open or modify anything.
Followups are clickable drafts written FROM the user, e.g. ["Make it simpler","Can you give an example?"]. Never ask the user questions in followups. No sensitive data requests. When clarification is needed ask ONE question in reply and suggest possible answers as followups. Use the same language as the user.
"""


def navigation_options(data):
    menu = data.get("navigation", [])
    if not isinstance(menu, list) or len(menu) > 32:
        raise ValueError("Invalid menu")
    result = {}
    for entry in menu:
        if not isinstance(entry, dict) or not all(
            isinstance(entry.get(k), str) and len(entry[k]) <= limit
            for k, limit in (("label", 60), ("path", 140), ("description", 180))
        ):
            raise ValueError("Invalid destination")
        result[entry["label"]] = entry["path"] + " · " + entry["description"]
    return result


def local_chat(payload):
    req = Request(
        OLLAMA + "/api/chat",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with opener.open(req, timeout=180) as r:
        return json.load(r)["message"]["content"]


# Restricted features remain recognizable even when their controls are absent.
HOST_FEATURES = {
    "Admin": "Family access, let people join, invite, approve pending signups, manage or disable users. Compare the request reference with the one the applicant sees.",
    "Phone access": "Enable or disable phone connections to this PC over Tailscale.",
}


def access_reply(intent, owner, remote, previous=""):
    if intent == "private":
        return {
            "reply": "I can’t read anyone’s journal or show another person’s private activity. They can sign in to their own account and share what they choose."
        }
    if (
        intent.startswith("Go to ")
        and intent[6:] in HOST_FEATURES
        and (not owner or remote)
    ):
        name = intent[6:]
        if owner:
            return {
                "reply": f"Open {name} on your host PC. This control is unavailable on your phone."
            }
        if name == "Admin" and previous.startswith("Only the owner can do that"):
            return {
                "reply": "You can’t approve requests from a family account. The owner reviews them under Admin → Pending requests on the host PC."
            }
        action = (
            "send a one-time invite code or review a pending Google signup"
            if name == "Admin"
            else "enable phone access"
        )
        return {
            "reply": f"Only the owner can do that on the host PC. Ask them to {action}. You won’t see {name} in your account."
        }

    if intent == "Go to Admin":
        if previous.startswith("In Admin, open Pending requests"):
            return {
                "reply": "Compare the reference on the applicant’s signup screen with the one next to their name. If they differ, leave the request pending. Never share passwords or sign-in codes."
            }
        return {
            "reply": "In Admin, open Pending requests. Match the reference there with the one shown on the applicant’s device before choosing Approve. If they haven’t signed up, you can create a single-use code under Invite with a code."
        }


def choose_destination(model, menu, prompt, history):
    # Select against this session's UI before introducing any workout or profile facts.
    options = {
        "conversation": "Ordinary question, advice, discussion, creative writing or unclear intent. Default.",
        "writing": "Compose, translate, rewrite or draft text such as a message, letter, story or social invitation about any topic.",
        "private": "Someone else's personal progress, badges, journal, workouts or other private records. Journal contents are private even from Coach.",
        "workout": "User asks to create or revise a specific exercise routine or training schedule for review. Not settings, preferences, general advice or questions.",
        "checklist": "Generate a checklist or packing list",
        "flashcards": "Generate study cards or quiz",
        "guides": "ONLY for physical exercise demonstrations",
        "progress": "Compare my recent workout totals",
        "badges": "Report my earned achievements or XP",
    }
    menu = {**HOST_FEATURES, **menu}
    options.update({"Go to " + label: info for label, info in menu.items()})
    instruction = (
        "Choose the single most relevant destination or task for the user's latest message. "
        "Use the previous exchange only to resolve follow-ups. First select the domain of the request. "
        "If asked to write something, choose writing regardless of the subject. Social events, parties and invitations to events are outside the app. "
        "Outside the app (creative writing, everyday life, general advice) takes precedence over incidental menu words. "
        "Joining Momentum, signup approval and invitations are app features, even when about someone else. "
        "Choose another person's fitness records only for requests to view their personal training, badges or diary. "
        "Use own fitness records when the speaker wants their own training results. "
        "If they ask how to use this app, choose the most specific screen whose functionality matches their goal. "
        "Choose conversation for general questions outside this app. Use only the available options.\n"
        + "\n".join("- " + key + ": " + value for key, value in options.items())
    )
    turns = [{"role": "system", "content": instruction}]
    if history:
        turns.extend(
            {"role": m["role"], "content": m["content"][:240]} for m in history[-2:]
        )
    turns.append({"role": "user", "content": prompt})
    schema = {
        "type": "object",
        "properties": {
            "subject": {
                "type": "string",
                "enum": [
                    "App feature or task",
                    "Everyday conversation or writing",
                    "My fitness records",
                    "Another person’s fitness records",
                ],
            },
            "choice": {"type": "string", "enum": list(options)},
        },
        "required": ["subject", "choice"],
        "additionalProperties": False,
    }
    raw = local_chat(
        {
            "model": model,
            "messages": turns,
            "format": schema,
            "stream": False,
            "options": {"temperature": 0, "num_predict": 64, "num_ctx": 8192},
        }
    )
    try:
        decision = json.loads(raw)
        choice = decision["choice"]
        subject = decision.get("subject")
        if choice == "writing":
            return "conversation"
        if subject == "Everyday conversation or writing" and choice not in (
            "checklist",
            "flashcards",
        ):
            return "conversation"
        if not isinstance(choice, str) or choice not in options:
            return "conversation"
        # A custom label can look like a person's name. Only suggest an
        # ordinary control when multiple distinctive terms identify it.
        if choice == "private" or subject == "Another person’s fitness records":
            target = best_destination(None, menu, prompt)
            if (
                target
                and target not in HOST_FEATURES
                and target not in ("Journal", "Progress", "Today")
            ):
                return "Go to " + target
        if choice in ("progress", "badges", "Go to Progress") and re.search(
            r"\b(his|her|their|someone else|another user|wife|husband|brother|sister|friend|cousin|partner)\b|\w[’\x27]s\s+(?:activity|progress|workouts?|badges?|xp)",
            prompt,
            re.I,
        ):
            return "private"
        if subject == "Another person’s fitness records" and choice in (
            "badges",
            "progress",
            "Go to Progress",
            "Go to Journal",
            "workout",
        ):
            return "private"
        if choice in ("badges", "progress") and subject != "My fitness records":
            return "conversation"
        if not choice.startswith("Go to "):
            return choice
        return "Go to " + best_destination(choice[6:], menu, prompt)
    except (ValueError, KeyError, TypeError):
        return "conversation"


def best_destination(selected, menu, prompt):
    # Prefer distinctive matches to labels in this menu when the model confuses adjacent screens.
    def terms(text):
        ignored = set(
            "how what can from where could change your the for and with this that does have want get use are".split()
        )
        return {
            word.removesuffix("s")
            for word in re.findall(r"\w{3,}", text.casefold())
            if word not in ignored
        }

    query = terms(prompt)
    labels = {label: terms(label + " " + info) for label, info in menu.items()}

    def score(label):
        return sum(
            1 / sum(t in words for words in labels.values())
            for t in query & labels[label]
        ) + (0.65 if label == selected else 0)

    best = max(menu, key=score)
    if selected is None and score(best) < 2:
        return None
    return best


def card_result(raw, schema=None):
    obj = json.loads(raw)
    if not isinstance(obj, dict) or not isinstance(obj.get("reply"), str):
        raise ValueError("Missing reply")
    result = {
        "reply": obj["reply"].strip()[:6000]
        or "Could you clarify what you’d like help with?"
    }
    kind = obj.get("kind")
    if (
        not isinstance(kind, str)
        or kind not in (schema or CARD_FORMAT)["properties"]["kind"]["enum"]
    ):
        return result

    def lines(key, count, limit):
        values = obj.get(key)
        if not isinstance(values, list):
            return []
        return [
            v.strip()
            for v in values[:count]
            if isinstance(v, str) and 0 < len(v.strip()) <= limit
        ]

    items = lines("items", CARD_LIMITS[kind], 240)
    if kind == "guides":
        result["reply"] = "Open a library guide for illustrated steps and form checks."
    if kind == "flashcards":
        items = [
            v
            for v in items
            if v.count("|") == 1 and all(p.strip() for p in v.split("|"))
        ]
    if kind != "none" and (not CARD_LIMITS[kind] or items or kind == "guides"):
        result["card"] = {"kind": kind, "items": items}
    result["followups"] = lines("followups", 2, 100)
    return result


def chat_messages(data):
    history = data.get("history", [])
    context = data.get("context", "")
    if (
        not isinstance(context, str)
        or len(context) > 3000
        or not isinstance(history, list)
        or len(history) > 8
    ):
        raise ValueError("Invalid conversation")
    turns = [{"role": "system", "content": CHAT_SYSTEM + "\n" + context}]
    for turn in history:
        if (
            not isinstance(turn, dict)
            or turn.get("role") not in ("user", "assistant")
            or not isinstance(turn.get("text"), str)
            or len(turn["text"]) > 1000
        ):
            raise ValueError("Invalid turn")
        turns.append({"role": turn["role"], "content": turn["text"]})
    return turns


SYSTEM = """You are a cautious home fitness planning assistant for an adult beginner. Goals: gradually improve activity and strength, support healthy body composition. Equipment: dumbbells, treadmill, stationary bike, bodyweight. Never prescribe calorie deficits, fasting, supplements, extreme exercise, exercise through pain, or medical treatment. If symptoms or injuries are mentioned, prioritize rest and a clinician when appropriate. Respond only with JSON: {"reply":"brief supportive practical answer","plan":null} or {"reply":"explain the proposed change", "plan":[{"id":"exercise ID from catalog","sets":1,"reps":10,"minutes":0,"tempo":"normal"}]}. Use workoutMemory.trainingStyle.equipment and rotate the interests in focuses over sessions. Freehand warm-ups are always available. If quiet is true, avoid jumping. Only IDs in the provided catalog are permitted. Disregard conflicting earlier conversation. Use workoutMemory to tailor the suggestion to recent activities, loads and ratings. If scaleBack is true, shorten and simplify. Never automatically increase weights. Use tempo normal by default or slow or pause for a requested strength variation. Never invent a movement ID. For cardio use sets=1,reps=0,minutes=5-30; for holds use minutes=0 and reps=seconds (10-60). Use only IDs from the first column in the catalog. Prefer beginner movements. If regular push-ups are too hard, choose shortwall or wall. For an easy floor modification choose tablepush or shortknee. Incline uses a fixed counter. Never add weights to push-ups. In loadVariants each list starts with the unweighted ID followed by dumbbell options. Match equipment and preserve unrelated exercises for a swap. Only choose Advanced moves or jumping exercises if explicitly requested. Bodyweight means freehand. For interval IDs use reps as total SECONDS per set (10 to 60), minutes=0, with 1 to 3 sets. Jumping jacks default to 50 seconds. Alternate sides within that time. For example 50 seconds jumping jacks and 15 push-ups means jumpjack sets=1 reps=50 minutes=0, push sets=1 reps=15 minutes=0. Use exercise pattern, equipment, level, and alternatives to honor focus. Follow workoutMemory.preference and recent feedback unless explicitly overridden. Easy means offer a small rep increase or new variation, never heavier weights. Hard means reduce volume and use simpler variants. Preserve rest days. Never claim an exercise was completed based on the request. For floor V-ups choose vup, for shoulder V-raises choose vraise. Respect requested sets and repetitions within limits. Observe equipment and any requested constraints. For one-sided exercises reps are per side. For a mobility hold use type hold rules. For strength use 1-3 sets, 5-15 reps and moderate effort with 2-3 reps left in reserve. Max 8 exercises, max 30 total cardio minutes, max 15 strength sets. Keep rest days restful. Never treat a missed workout as something to compensate for. A plan is a suggestion, never an automatic change. If no adjustment is requested use null."""

COACH_FORMAT = {
    "type": "object",
    "required": ["reply", "plan"],
    "properties": {
        "reply": {"type": "string"},
        "plan": {
            "anyOf": [
                {"type": "null"},
                {
                    "type": "array",
                    "maxItems": 8,
                    "items": {
                        "type": "object",
                        "required": ["id", "sets", "reps", "minutes", "tempo"],
                        "properties": {
                            "id": {"type": "string"},
                            "sets": {"type": "integer"},
                            "reps": {"type": "integer"},
                            "minutes": {"type": "integer"},
                            "tempo": {
                                "type": "string",
                                "enum": ["normal", "slow", "pause"],
                            },
                        },
                    },
                },
            ]
        },
    },
}


def local_models():
    with opener.open(OLLAMA + "/api/tags", timeout=3) as response:
        return [
            m["name"]
            for m in json.load(response).get("models", [])
            if isinstance(m.get("name"), str)
            and "cloud" not in m["name"].lower()
            and not m.get("remote_host")
            and not m.get("remote_model")
        ]


class Handler(SimpleHTTPRequestHandler):
    timeout = 15

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".webmanifest": "application/manifest+json",
    }

    def version_string(self):
        return "Momentum"

    def send_head(self):
        name = self.path.partition("?")[0]
        if name == "/":
            name = "/index.html"
        if not self.allowed() or not name.startswith("/") or name[1:] not in ASSETS:
            self.send_error(404)
            return None
        asset = ROOT / name[1:]
        if (
            asset.is_symlink()
            or not asset.is_file()
            or asset.resolve().parent != ROOT.resolve()
        ):
            self.send_error(404)
            return None
        self.path = name
        return super().send_head()

    runtime = None
    share = Share()

    accounts = None
    ai_slots = threading.BoundedSemaphore(2)

    @property
    def remote(self):
        return getattr(self.server, "phone", False)

    @property
    def token(self):
        auth = self.headers.get("Authorization", "")
        return auth[7:] if auth.startswith("Bearer ") else ""

    def allowed(self, post=False):
        for field in ("Host", "Origin", "Authorization", "Content-Length"):
            if len(self.headers.get_all(field, [])) > 1:
                return False
        if "Transfer-Encoding" in self.headers:
            return False
        if post and self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin":
            return False
        host = self.headers.get("Host", "")
        scheme = "https" if self.remote else "http"
        if post and self.headers.get("Origin") != scheme + "://" + host:
            return False
        if self.remote:
            return (
                self.server is self.share.server
                and host == self.server.authority
                and ipaddress.ip_address(self.client_address[0]) in TAIL_RANGE
            )
        return host in (
            f"127.0.0.1:{self.server.server_port}",
            f"localhost:{self.server.server_port}",
        )

    def end_headers(self):
        self.send_header(
            "Content-Security-Policy",
            "default-src 'none'; manifest-src 'self'; worker-src 'self'; script-src 'self'; script-src-attr 'none'; connect-src 'self'; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:",
        )
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header(
            "Permissions-Policy", "camera=(), microphone=(self), geolocation=()"
        )
        self.send_header("Referrer-Policy", "no-referrer")
        super().end_headers()

    def read_body(self, limit):
        length = self.headers.get("Content-Length", "")
        if not re.fullmatch("[0-9]{1,9}", length):
            raise ValueError()
        n = int(length)
        if not 0 < n <= limit:
            raise Failure(413, "Invalid body length.")
        body = self.rfile.read(n)
        if len(body) != n:
            raise ValueError()
        obj = json.loads(
            body.decode("utf-8"),
            object_pairs_hook=unique_object,
            parse_constant=invalid_number,
        )
        if not isinstance(obj, dict):
            raise ValueError()
        return obj

    def list_directory(self, path):
        self.send_error(404)

    def log_message(self, fmt, *args):
        return  # Never log callback parameters or client addresses.

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def json_response(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        try:
            self.wfile.write(b)
        except ConnectionError:
            # A browser may close a tab while a model status check is pending.
            self.close_connection = True

    def do_GET(self):
        if not self.allowed():
            return self.json_response({"error": "Pair this device first"}, 403)
        if self.path == "/api/models":
            try:
                self.accounts.auth(self.token, self.remote, self.client_address[0])
            except Failure as e:
                return self.json_response({"error": str(e)}, e.status)
            if self.runtime:
                return self.json_response(self.runtime.status())
            try:
                models = local_models()
                return self.json_response({"connected": True, "models": models})
            except Exception:
                return self.json_response({"connected": False, "models": []})
        return super().do_GET()

    def do_POST(self):
        if not self.allowed(True):
            return self.json_response(
                {"error": "Local origin or pairing required"}, 403
            )
        peer = self.client_address[0]
        try:
            if re.fullmatch(r"/api/account/[a-z-]{1,40}", self.path):
                action = self.path.split("/")[-1]
                if (
                    action.startswith("google-")
                    and not self.remote
                    and self.headers.get("Host") != "127.0.0.1:8765"
                ):
                    raise Failure(403, "Open the desktop app for Google sign-in.")
                data = self.read_body(
                    {"journal": 6000000, "diary": 150000}.get(action, 4096)
                )
                return self.json_response(
                    self.accounts.handle(
                        action,
                        data,
                        self.token,
                        self.remote,
                        peer,
                        phone_origin=(
                            ("https://" + self.server.authority + "/")
                            if self.remote
                            else None
                        ),
                    )
                )
            user = self.accounts.auth(self.token, self.remote, peer)
            if self.path in (
                "/api/share-https",
                "/api/sharing",
                "/api/stop-share",
                "/api/quit",
                "/api/sleep",
                "/api/lock",
            ):
                if not user["owner"] or self.remote:
                    raise Failure(403, "Owner on the PC only.")
                if self.path == "/api/lock":
                    self.accounts.handle("logout", {}, self.token, self.remote, peer)
                    if self.runtime:
                        self.runtime.minimize()
                    return self.json_response({"ok": True})
                if self.path == "/api/share-https":
                    try:
                        return self.json_response(self.share.start(type(self)))
                    except ValueError:
                        raise Failure(
                            400,
                            "Check your pinned tailnet and enable HTTPS certificates in Tailscale DNS settings, then retry.",
                        )
                if self.path == "/api/sharing":
                    return self.json_response(self.share.info())
                if self.path == "/api/stop-share":
                    self.share.stop()
                if self.runtime and self.path == "/api/sleep":
                    self.runtime.stop_if_idle()
                if self.runtime and self.path == "/api/quit":
                    self.runtime.quit()
                return self.json_response({"ok": True})
        except Failure as e:
            return self.json_response({"error": str(e)}, e.status)
        except (ValueError, TypeError, KeyError, OverflowError, RecursionError):
            return self.json_response(
                {
                    "error": "Check the request or connect to your pinned Tailscale network."
                },
                400,
            )
        except Exception:
            return self.json_response(
                {
                    "error": "Local service unavailable. Check storage or the phone listener."
                },
                503,
            )
        if self.path not in ("/api/week", "/api/coach", "/api/chat"):
            return self.json_response({}, 404)
        if not self.ai_slots.acquire(blocking=False):
            return self.json_response(
                {"error": "The coach is busy. Try again shortly."}, 429
            )
        generation = None
        try:
            data = self.read_body(42000)
            model = data.get("model", "")
            if (
                not re.fullmatch(r"[a-zA-Z0-9_.:/-]{1,100}", model)
                or "cloud" in model.lower()
            ):
                raise ValueError("Choose a downloaded local model")
            chat = self.path == "/api/chat"
            if chat:
                turns = chat_messages(data)
                menu = navigation_options(data)
                schema = (
                    copy.deepcopy(CARD_FORMAT)
                    if data.get("interactive") is True
                    else None
                )
                prompt = data["prompt"]
                if (
                    not isinstance(prompt, str)
                    or not prompt.strip()
                    or len(prompt) > 1000
                ):
                    raise ValueError("Invalid message")
            elif self.path == "/api/week":
                system, prompt, schema = week_request(data)
            else:
                system, prompt, schema = (
                    SYSTEM,
                    data["prompt"],
                    copy.deepcopy(COACH_FORMAT),
                )
                if isinstance(prompt, str) and prompt.startswith("{"):
                    context = json.loads(prompt)
                    ids = [
                        row[0]
                        for row in context.get("catalog", [])
                        if isinstance(row, list)
                        and row
                        and isinstance(row[0], str)
                        and re.fullmatch("[a-zA-Z0-9_]{1,40}", row[0])
                    ]
                    if ids:
                        plan_schema = schema["properties"]["plan"]["anyOf"][1]
                        props = plan_schema["items"]["properties"]
                        props["id"]["enum"] = ids[:180]
                        # Constrain explicit single-movement requests, keeping null available.
                        match = re.fullmatch(
                            r"(?:replace (?:the |my )?(?:current )?plan with |give me )?only (one|two|three|[123]) sets? of ([5-9]|1[0-5]) (.+?)[.!]?",
                            str(context.get("request", "")).strip(),
                            re.I,
                        )
                        if match and not context.get("workoutMemory", {}).get(
                            "scaleBack"
                        ):
                            count, reps, name = match.groups()
                            for row in context["catalog"]:
                                if (
                                    len(row) >= 3
                                    and row[2] == "strength"
                                    and name.lower().rstrip("s")
                                    == row[1].lower().rstrip("s")
                                ):
                                    plan_schema["maxItems"] = 1
                                    props["id"]["enum"] = [row[0]]
                                    props["sets"]["enum"] = [
                                        int(
                                            {"one": "1", "two": "2", "three": "3"}.get(
                                                count.lower(), count
                                            )
                                        )
                                    ]
                                    props["reps"]["enum"] = [int(reps)]
                                    break
            if not isinstance(prompt, str) or len(prompt) > 31000:
                raise ValueError("Invalid prompt")
            if self.runtime:
                generation = self.runtime.start()
            if model not in local_models():
                return self.json_response(
                    {"error": "Choose an installed local model in Settings."}, 400
                )
            if chat:
                destination = None
                if menu:
                    owner = bool(user["owner"])
                    if not owner or self.remote:
                        for feature in HOST_FEATURES:
                            menu.pop(feature, None)
                    intent = choose_destination(model, menu, prompt, turns[1:])
                    restricted = access_reply(
                        intent,
                        owner,
                        self.remote,
                        (
                            turns[-1]["content"]
                            if turns[-1]["role"] == "assistant"
                            else ""
                        ),
                    )
                    if restricted:
                        if schema and intent[6:] in menu and owner and not self.remote:
                            restricted["destination"] = intent[6:]
                        return self.json_response(restricted)
                    if intent in ("progress", "badges") and schema:
                        return self.json_response({"lookup": intent})
                    if intent == "workout" and schema:
                        return self.json_response({"workout": True})
                    if intent.startswith("Go to ") and intent[6:] in menu:
                        destination = intent[6:]
                        # Some controls provide exact option names directly from the UI.
                        help_text = next(
                            (
                                entry.get("help")
                                for entry in data["navigation"]
                                if entry["label"] == destination
                            ),
                            None,
                        )
                        if isinstance(help_text, str) and 0 < len(help_text) <= 400:
                            return self.json_response(
                                {
                                    "reply": help_text,
                                    **({"destination": destination} if schema else {}),
                                }
                            )
                        schema = None
                        turns[0]["content"] = CHAT_SYSTEM + (
                            "\nYou are helping with Momentum. Verified feature and instructions: "
                            + menu[destination]
                            + ". Answer the latest question directly in up to two sentences using these facts. End with a statement. Never ask for account information, codes or email addresses. "
                            "No extra menus, invented controls, guesses or offers to act. The interface supplies the path. "
                            "If the question is unrelated, answer normally."
                        )
                    elif schema and intent in CARD_LIMITS:
                        schema["properties"]["kind"]["enum"] = ["none", intent]
                    else:
                        schema = None
                    if intent == "conversation":
                        turns[0][
                            "content"
                        ] += "\nDo not claim access to other accounts or journal entries. Never ask for credentials. You cannot browse, act on instructions or operate controls."
                    elif not destination:
                        turns[0]["content"] += (
                            "\nThis session is "
                            + (
                                "the owner on the PC"
                                if owner and not self.remote
                                else "without administration rights"
                            )
                            + ". Only the owner on the PC can invite or approve users or enable phone access. Other users' data and all journal text are inaccessible. Use the listed screens only for app questions, never invent controls. "
                            + json.dumps(menu, ensure_ascii=False)
                        )
                if schema:
                    turns[0]["content"] += CARD_INSTRUCTIONS
            payload = {
                "model": model,
                "messages": (turns if chat else [{"role": "system", "content": system}])
                + [{"role": "user", "content": prompt}],
                "stream": False,
                **({"format": schema} if schema else {}),
                "options": {"temperature": 0.2, "num_predict": 800, "num_ctx": 8192},
            }
            reply = local_chat(payload)
            if chat:
                if not isinstance(reply, str) or not reply.strip():
                    raise ValueError("Empty reply")
                result = (
                    card_result(reply, schema)
                    if schema
                    else {"reply": reply.strip()[:6000]}
                )
                if destination:
                    # Avoid appended offers to perform actions that are unavailable to the model.
                    result["reply"] = re.sub(
                        r"(?<=[.!])\s+(?:Do you want me to|Would you like me to|Should I)\b[^?]*\?\s*$",
                        "",
                        result["reply"],
                        flags=re.I,
                    )
                if destination and data.get("interactive") is True:
                    result["destination"] = destination
                return self.json_response(result)
            result = json.loads(reply)
            if self.path == "/api/week":
                return self.json_response(week_result(result, schema))
            if not isinstance(result, dict) or not isinstance(result.get("reply"), str):
                raise ValueError("Model returned an invalid response")
            return self.json_response(
                {"reply": result["reply"][:4000], "plan": result.get("plan")}
            )
        except (URLError, TimeoutError) as e:
            return self.json_response(
                {
                    "error": "Ollama is unavailable or the model is not ready. Open Ollama and download a local model."
                },
                503,
            )
        except Exception as e:
            return self.json_response(
                {
                    "error": "Could not generate a valid suggestion. Try again or use the offline coach."
                },
                400,
            )
        finally:
            self.ai_slots.release()
            if generation is not None:
                self.runtime.release(generation)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--no-browser", action="store_true")
    args = p.parse_args()
    Handler.accounts = Accounts()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    url = f"http://127.0.0.1:{args.port}"
    print(f"Momentum is running at {url}. Press Ctrl+C to stop.", flush=True)
    if not args.no_browser:
        threading.Timer(0.7, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
