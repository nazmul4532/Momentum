"""Opt-in, session-scoped phone access. One interface and a new secret per start."""

import ipaddress, threading, ssl, re, tempfile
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


def phone_context(address):
    """Issue only for this pinned device. Never accept a hostname from the browser."""
    cli = (
        str(Path(os.environ["ProgramFiles"]) / "Tailscale" / "tailscale.exe")
        if os.name == "nt"
        else "tailscale"
    )

    def run(args):
        return subprocess.check_output(
            [cli, *args],
            timeout=60,
            stderr=subprocess.DEVNULL,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )

    info = json.loads(run(["status", "--json"]))
    name = info["Self"]["DNSName"].rstrip(".")
    if address not in verified_addresses(
        info, PIN.read_text("ascii").strip()
    ) or not re.fullmatch(r"[a-z0-9-]+\.[a-z0-9-]+\.ts\.net", name):
        raise ValueError("Check the personal tailnet.")
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    with tempfile.TemporaryDirectory() as folder:
        cert, key = Path(folder) / "chain.pem", Path(folder) / "private.pem"
        run(["cert", "--cert-file", str(cert), "--key-file", str(key), name])
        context.load_cert_chain(cert, key)
    if address not in addresses():
        raise ValueError("Network changed")
    return name, context


class PhoneServer(ThreadingHTTPServer):
    tls = None

    def finish_request(self, request, client_address):
        if self.tls is None:
            return super().finish_request(request, client_address)
        request.settimeout(15)
        try:
            with self.tls.wrap_socket(request, server_side=True) as secure:
                super().finish_request(secure, client_address)
        except (ssl.SSLError, TimeoutError, ConnectionError):
            return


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
            url = (
                ("https" if self.server.tls else "http")
                + "://"
                + self.server.authority
                + "/"
            )
            return {
                "active": True,
                "url": url,
                "qr": segno.make(url, micro=False).svg_data_uri(scale=5, light="white"),
            }

    def start(self, handler, secure=False):
        import segno

        with self.lock:
            if self.server:
                return self.info()
            options = addresses()
            if not options:
                raise ValueError("Connect to the pinned personal tailnet first.")
            address = options[0]
            host, context = address, None
            if secure:
                try:
                    host, context = phone_context(address)
                except (
                    OSError,
                    subprocess.SubprocessError,
                    ValueError,
                    KeyError,
                    TypeError,
                ) as exc:
                    raise ValueError("Certificate unavailable") from exc
            listener = PhoneServer((address, 8766), handler)
            listener.tls = context
            listener.authority = f"{host}:8766"
            listener.phone = True
            listener.closed = threading.Event()
            self.server = listener
            threading.Thread(target=listener.serve_forever, daemon=True).start()
            threading.Thread(
                target=self.watch_network, args=(listener, address), daemon=True
            ).start()
            return self.info()
