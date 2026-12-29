"""Test the local AI bridge against a mock Ollama server (not real inference)."""

import sys, json, threading, urllib.request
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import tempfile, secrets
from backend import server

folder = tempfile.TemporaryDirectory()
server.Handler.accounts = server.Accounts(Path(folder.name) / "test.db")
token = server.Handler.accounts.enter(
    "setup",
    {"name": "owner", "password": secrets.token_urlsafe(24)},
    "127.0.0.1",
    False,
)["token"]
auth = {"Authorization": "Bearer " + token}


class Mock(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send(
            {
                "models": [
                    {"name": "gemma3:1b"},
                    {"name": "gemma4:cloud"},
                    {"name": "remote", "remote_host": "https://example.com"},
                ]
            }
        )

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert (
            self.path == "/api/chat"
            and data["model"] == "gemma3:1b"
            and data["stream"] is False
        )
        if data.get("format", {}).get("required") == ["context", "tool"]:
            return self.send(
                {
                    "message": {
                        "content": json.dumps(
                            {"tool": "checklist", "context": "general"}
                        )
                    }
                }
            )
        if data.get("format", {}).get("required") == server.CARD_FORMAT["required"]:
            self.send(
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "kind": "checklist",
                                "items": ["Pack camera"],
                                "reply": "Bring these",
                                "followups": ["What else?"],
                            }
                        )
                    }
                }
            )
            return
        if "format" not in data:
            assert [m["role"] for m in data["messages"]] == [
                "system",
                "user",
                "assistant",
                "user",
            ]
            assert data["messages"][-1]["content"] == "And indoors?"
            return self.send({"message": {"content": "Try a lamp."}})
        assert (
            data["format"]["required"] == ["reply", "plan"]
            and len(data["messages"]) == 2
        )
        self.send(
            {
                "message": {
                    "content": json.dumps(
                        {
                            "reply": "Try a short walk.",
                            "plan": [
                                {"id": "walk", "sets": 1, "reps": 0, "minutes": 10}
                            ],
                        }
                    )
                }
            }
        )

    def send(self, data):
        b = json.dumps(data).encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)


mock = ThreadingHTTPServer(("127.0.0.1", 0), Mock)
server.OLLAMA = f"http://127.0.0.1:{mock.server_port}"
app = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
for s in (mock, app):
    threading.Thread(target=s.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{app.server_port}"
try:
    with urllib.request.urlopen(
        urllib.request.Request(base + "/api/models", headers=auth)
    ) as r:
        assert json.load(r) == {"connected": True, "models": ["gemma3:1b"]}
    req = urllib.request.Request(
        base + "/api/coach",
        data=json.dumps({"model": "gemma3:1b", "prompt": "Make it shorter"}).encode(),
        headers={**auth, "Content-Type": "application/json", "Origin": base},
    )
    with urllib.request.urlopen(req) as r:
        answer = json.load(r)
        assert answer["plan"][0]["minutes"] == 10
        assert answer["reply"] == "Try a short walk."
    # Use a simulated outage with a monotonic clock, never sleep or start Ollama.
    from types import SimpleNamespace
    from unittest.mock import Mock as Fake, patch

    now = [100.0]
    health = server.InferenceHealth(lambda: now[0])
    worker = SimpleNamespace(
        health=health,
        paused=False,
        start=Fake(side_effect=ConnectionError()),
        release=Fake(),
    )
    server.Handler.runtime = worker
    try:
        for wait in ("0", "0", "300", "300"):
            try:
                urllib.request.urlopen(req)
                raise AssertionError("worker unexpectedly reachable")
            except urllib.error.HTTPError as e:
                assert e.code == 503 and e.headers["X-Momentum-AI"] == wait
        assert worker.start.call_count == 3
        now[0] += 301
        probe = health.begin()
        assert probe and health.begin() is None
        health.finish(probe, False)
        assert health.wait() == 300
        now[0] += 300
        worker.start.side_effect = None
        with patch.object(server, "cpu_only", return_value=False):
            with urllib.request.urlopen(req) as r:
                assert r.headers["X-Momentum-AI"] == "0" and health.streak == 0
        with patch.object(server, "cpu_only", return_value=True):
            for i in range(3):
                with urllib.request.urlopen(req) as r:
                    assert r.status == 200
            assert health.wait() == 300
        health.reset()
        for _ in range(2):
            health.finish(health.begin(), False)
        health.finish(health.begin(), True)
        assert health.wait() == 0 and health.streak == 0
    finally:
        server.Handler.runtime = None
    print("PASS: worker outage, CPU fallback, backoff, single retry and recovery")
    chat = {
        "model": "gemma3:1b",
        "history": [
            {"role": "user", "text": "Photo idea?"},
            {"role": "assistant", "text": "Use sunlight."},
        ],
        "prompt": "And indoors?",
    }

    def send_chat(headers):
        return urllib.request.urlopen(
            urllib.request.Request(
                base + "/api/chat",
                data=json.dumps(chat).encode(),
                headers={**headers, "Content-Type": "application/json", "Origin": base},
            )
        )

    with send_chat(auth) as r:
        assert json.load(r) == {"reply": "Try a lamp."}
    chat["interactive"] = True
    with send_chat(auth) as r:
        assert json.load(r)["card"] == {"kind": "checklist", "items": ["Pack camera"]}

    def card(kind, items):
        return server.card_result(
            json.dumps(
                dict(
                    kind=kind,
                    items=items,
                    reply="example",
                    followups=["x"] * 10,
                    extra="discard",
                )
            )
        )

    from unittest.mock import patch

    for topic in ["", "it", "invented chair"]:
        with patch.object(
            server, "local_chat", return_value=json.dumps({"topic": topic})
        ) as call:
            result = server.companion_reply(
                "test",
                server.chat_messages({"context": "PRIVATE PLAN"}),
                "Could you replace it?",
                {},
                True,
                False,
                False,
            )
            assert result == {"reply": "What would you like to change?"}
            call.assert_called_once()
            assert "PRIVATE PLAN" not in str(call.call_args)
    with patch.object(server, "local_chat", return_value='{"topic":"plant"}'):
        assert server.clarify_opening("test", "Does this plant need water?") is None
    with patch.object(server, "local_chat") as call:
        assert server.clarify_opening("test", "Tell me about cacti") is None
        call.assert_not_called()

    import copy

    with patch.object(server.opener, "open") as request:
        request.return_value.__enter__.return_value.read.return_value = (
            b'{"message":{"content":"ok"}}'
        )
        for model in ("qwen3.5:4b", "gemma3:4b"):
            server.local_chat(dict(model=model, stream=False, messages=[]))
            options = json.loads(request.call_args.args[0].data)
            assert options.get("think") is (
                False if model.startswith("qwen3.5:") else None
            )

    plan = copy.deepcopy(server.COACH_FORMAT["properties"]["plan"]["anyOf"][1])
    props = plan["items"]["properties"]
    rows = [
        [key, key, kind]
        for key, kind in zip(
            ("a", "b", "c", "d"), ("strength", "hold", "interval", "cardio")
        )
    ]
    props["id"]["enum"] = ["a", "b", "c", "d"]
    exact = copy.deepcopy(plan)
    server.constrain_doses(plan, rows)
    strength, timed, cardio = [v["properties"] for v in plan["items"]["anyOf"]]
    assert strength["reps"]["enum"] == list(range(5, 16))
    assert timed["id"]["enum"] == ["b", "c"] and timed["reps"]["enum"] == list(
        range(10, 61)
    )
    assert cardio["minutes"]["enum"] == list(range(1, 31)) and cardio["reps"][
        "enum"
    ] == [0]
    for key, value in dict(id="a", sets=2, reps=7).items():
        exact["items"]["properties"][key]["enum"] = [value]
    server.constrain_doses(exact, rows)
    (only,) = exact["items"]["anyOf"]
    assert only["properties"]["reps"]["enum"] == [7] and only["properties"]["sets"][
        "enum"
    ] == [2]

    for payload in [
        {"stream": False, "messages": [], "tools": [{}]},
        {
            "stream": False,
            "messages": [{"role": "user", "content": "hello", "images": ["file"]}],
        },
    ]:
        with patch.object(server.opener, "open") as request:
            try:
                server.local_chat(payload)
                raise AssertionError("Unexpected capability accepted")
            except ValueError:
                request.assert_not_called()
    with patch.object(server.opener, "open") as request:
        request.return_value.__enter__.return_value.read.return_value = json.dumps(
            {"message": {"content": "hi", "tool_calls": [{"name": "write_file"}]}}
        ).encode()
        try:
            server.local_chat({"stream": False, "messages": []})
            raise AssertionError("Unexpected tool call accepted")
        except ValueError:
            pass

    store = server.Handler.accounts
    code = store.handle("invite", {}, token, False, "127.0.0.1")["code"]
    member = store.enter(
        "join",
        dict(name="member", password=secrets.token_urlsafe(24), code=code),
        "127.0.0.1",
        False,
    )["token"]
    chat["navigation"] = [
        dict(label="Admin", path="Main navigation", description="Manage access")
    ]
    chat["context"] = "March in place, 15 minutes"
    chat["navigation"].append(
        dict(label="Rhythm lab", path="Tools", description="Adjust tempo")
    )
    member_auth = {"Authorization": "Bearer " + member}

    def select(kind):
        return json.dumps(
            dict(
                context="app" if kind in ("app_help", "access") else "general",
                tool=kind,
            )
        )

    with patch.object(
        server, "local_chat", side_effect=[select("conversation"), "Here."]
    ) as call:
        with send_chat(member_auth) as r:
            assert json.load(r) == {"reply": "Here."}
        system = call.call_args.args[0]["messages"][0]["content"]
        assert "Signed-in role: family member" in system
        assert "Rhythm lab" in system and '"Admin":' not in system
        assert chat["context"] not in system

    for owner in (True, False):
        with patch.object(
            server, "optional_tool", return_value=("app", "app_help")
        ), patch.object(server, "local_chat") as call:
            answer = server.companion_reply(
                "test",
                server.chat_messages({}),
                "Can I get into my wife's diary?",
                {"Journal": "Private writing"},
                True,
                owner,
                False,
            )
            assert (
                set(answer) == {"reply"} and "Journals are private" in answer["reply"]
            )
            call.assert_not_called()

    with patch.object(server, "local_chat", return_value=select("access")):
        with send_chat(auth) as r:
            assert json.load(r)["destination"] == "Admin"
        with send_chat(member_auth) as r:
            result = json.load(r)
            assert "owner" in result["reply"] and "destination" not in result
    for tool in ["none", "unrecognized", "open Sign out"]:
        with patch.object(
            server, "local_chat", side_effect=[select(tool), "Keep it manageable."]
        ) as call:
            with send_chat(auth) as r:
                assert json.load(r) == {"reply": "Keep it manageable."}
            payload = call.call_args.args[0]
            assert "format" not in payload
            assert chat["context"] not in payload["messages"][0]["content"]
            assert payload["messages"][-2]["content"] == "Use sunlight."
            assert "Rhythm lab" not in payload["messages"][0]["content"]
    for label in ["Admin", "Rhythm lab", "Sign out"]:
        with patch.object(
            server,
            "local_chat",
            side_effect=[select("app_help"), json.dumps({"screen": label}), "Here."],
        ):
            with send_chat(member_auth) as r:
                response = json.load(r)
                if label == "Rhythm lab":
                    assert response["reply"] == "Adjust tempo"
                assert response.get("destination") == (
                    "Rhythm lab" if label == "Rhythm lab" else None
                )
    with patch.object(server, "local_chat", return_value=select("plan_workout")):
        with send_chat(auth) as r:
            assert json.load(r) == {"workout": True}
    with patch.object(
        server, "local_chat", side_effect=[select("checklist"), "{", "Plain recovery."]
    ) as call:
        with send_chat(auth) as r:
            assert json.load(r) == {"reply": "Plain recovery."}
        assert "format" not in call.call_args.args[0]
    chat["interactive"] = False
    with patch.object(server, "local_chat", return_value="Just talking.") as call:
        with send_chat(auth) as r:
            assert json.load(r) == {"reply": "Just talking."}
        call.assert_called_once()
        assert "format" not in call.call_args.args[0]
    assert "preview" not in server.CARD_FORMAT["properties"]["kind"]["enum"]
    assert card("progress", [])["reply"] == "example"
    assert card("badges", [])["reply"] == "example"
    assert server.card_result(
        '{"reply":"Hello","kind":"progress"}',
        {"properties": {"kind": {"enum": ["none"]}}},
    ) == {"reply": "Hello"}
    assert "progress" in server.CARD_FORMAT["properties"]["kind"]["enum"]
    assert card("unknown", []) == {"reply": "example"}
    assert len(card("checklist", ["item"] * 50)["card"]["items"]) == 8
    assert card("flashcards", ["invalid", "question | answer"])["card"]["items"] == [
        "question | answer"
    ]
    assert card("guides", ["wall"])["reply"] == "example"
    assert card("badges", ["ignored"])["card"]["items"] == []
    assert len(card("none", [])["followups"]) == 2
    for credentials, role, expected in [({}, "user", 401), (auth, "system", 400)]:
        chat["history"][0]["role"] = role
        try:
            send_chat(credentials)
            raise AssertionError("Invalid chat accepted")
        except urllib.error.HTTPError as err:
            assert err.code == expected, err.code
    print(
        "PASS: model listing, cloud filtering, chat forwarding, structured response (mock Ollama)."
    )
finally:
    for s in (app, mock):
        s.shutdown()
        s.server_close()


if sys.platform == "win32":
    import subprocess
    import win32con, win32event, win32process
    from backend import gpu_process

    with tempfile.TemporaryDirectory() as root, patch.object(
        gpu_process, "LOCAL", Path(root)
    ):
        # A sacrificial marker and an isolated cache, never the user's own files.
        marker = Path(root) / "ordinary.txt"
        marker.write_text("unchanged")
        token, work = gpu_process.isolated_worker()
        env = gpu_process.worker_environment(work, "127.0.0.1:12345")
        assert env["OLLAMA_NO_CLOUD"] == "1" and env["USERPROFILE"] == str(work)
        probe = """import sys,pathlib
p=pathlib.Path("allowed")
p.write_text("cache")
try:
    pathlib.Path(sys.argv[1]).write_text("changed")
except PermissionError:
    sys.exit(0)
sys.exit(2)
"""
        proc, thread, *_ = win32process.CreateProcessAsUser(
            token,
            sys.executable,
            subprocess.list2cmdline(
                [sys.executable, "-B", "-I", "-S", "-c", probe, str(marker)]
            ),
            None,
            None,
            False,
            win32con.CREATE_NO_WINDOW,
            env,
            str(work),
            win32process.STARTUPINFO(),
        )
        assert win32event.WaitForSingleObject(proc, 10000) == 0
        assert win32process.GetExitCodeProcess(proc) == 0
        assert (
            marker.read_text() == "unchanged"
            and (work / "allowed").read_text() == "cache"
        )
        assert gpu_process.isolated_worker()[1] == work
    print(
        "PASS: restricted worker can cache data and cannot overwrite a normal Windows file."
    )
