"""Disposable Personal server. Never touch installed accounts."""
import sys
import tempfile
import threading
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend import server

with tempfile.TemporaryDirectory() as folder:
    server.Handler.accounts = server.Accounts(Path(folder) / "fixture.db")
    with server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler) as http:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        print(http.server_port, flush=True)
        sys.stdin.readline()
        http.shutdown()
