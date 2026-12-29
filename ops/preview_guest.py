"""Serve the reviewed guest build on Windows loopback, never the source tree."""

import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from check_guest import ROOT, review

folder = ROOT / "guest-build"
inventory = json.loads((ROOT / "guest-inventory.json").read_text())
review(folder, inventory)
assets = {"/" + name: (folder / name).read_bytes() for name in inventory}
types = {
    "html": "text/html",
    "css": "text/css",
    "js": "text/javascript",
    "svg": "image/svg+xml",
}


class Guest(BaseHTTPRequestHandler):
    def do_GET(self):
        path = "/index.html" if self.path == "/" else self.path
        if path not in assets or self.headers.get("Host") != "127.0.0.1:8799":
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", types[path.split(".")[-1]] + "; charset=utf-8")
        self.send_header("Content-Length", str(len(assets[path])))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Permissions-Policy", "camera=(), microphone=(), geolocation=()"
        )
        self.end_headers()
        self.wfile.write(assets[path])

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 8799), Guest) as preview:
        print("Guest preview at http://127.0.0.1:8799/ · Ctrl+C to stop", flush=True)
        try:
            preview.serve_forever()
        except KeyboardInterrupt:
            pass
