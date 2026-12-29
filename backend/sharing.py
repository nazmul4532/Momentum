"""Opt-in, session-scoped phone access. One interface and a new secret per start."""

import ipaddress, threading
from http.server import ThreadingHTTPServer
from pathlib import Path
import json, os, subprocess

TAIL_RANGE = ipaddress.ip_network("100.64.0.0/10")
PIN = (
    Path(os.getenv("LOCALAPPDATA", Path.home() / ".config")) / "Momentum" / "tailnet-id"
)


def verified_addresses(status, pin):
    if status.get("BackendState") != "Running":
        return set()
    if pin is not None and (
        not pin or (status.get("CurrentTailnet") or {}).get("StableID") != pin
    ):
        return set()
    return {
        ip
        for ip in status["Self"]["TailscaleIPs"]
        if ipaddress.ip_address(ip) in TAIL_RANGE
    }


def tailscale_addresses():
    try:
        try:
            pin = PIN.read_text(encoding="ascii").strip()
        except FileNotFoundError:
            return set()
        cli = (
            str(Path(os.environ["ProgramFiles"]) / "Tailscale" / "tailscale.exe")
            if os.name == "nt"
            else "tailscale"
        )
        raw = subprocess.check_output(
            [cli, "status", "--json"],
            timeout=3,
            stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        return verified_addresses(json.loads(raw), pin)
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        return set()


def addresses():
    # A missing or unreadable pin must not enable another network.
    return sorted(tailscale_addresses()) if PIN.is_file() else []


class Share:
    def __init__(self):
        self.lock = threading.RLock()
        self.server = None

    def watch_network(self, listener, address):
        while not listener.closed.wait(10):
            if address not in addresses():
                with self.lock:
                    if self.server is listener:
                        self.stop()
                return

    def stop(self):
        with self.lock:
            listener, self.server = self.server, None
            if listener:
                listener.closed.set()
                listener.shutdown()
                listener.server_close()
                listener.RequestHandlerClass.accounts.revoke(remote=True)

    def info(self):
        import segno

        with self.lock:
            if not self.server:
                return {"active": False}
            url = "http://%s:%d/" % self.server.server_address
            return {
                "active": True,
                "url": url,
                "qr": segno.make(url, micro=False).svg_data_uri(scale=5, light="white"),
            }

    def start(self, handler):
        import segno

        with self.lock:
            if self.server:
                return self.info()
            options = addresses()
            if not options:
                raise ValueError("Connect to the pinned personal tailnet first.")
            address = options[0]
            listener = ThreadingHTTPServer((address, 8766), handler)
            listener.phone = True
            listener.closed = threading.Event()
            self.server = listener
            threading.Thread(target=listener.serve_forever, daemon=True).start()
            threading.Thread(
                target=self.watch_network, args=(listener, address), daemon=True
            ).start()
            return self.info()
