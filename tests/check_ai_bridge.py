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
