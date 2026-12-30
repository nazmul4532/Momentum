"""Windows launcher. The app owns only its HTTP listener and a private Ollama job."""

import os, subprocess, threading, time, sys
from pathlib import Path
import pywintypes
import win32api, win32con, win32gui, win32job, win32process
from backend import server

URL = "http://127.0.0.1:8765"
TITLE = "Momentum"
LOCAL = Path(os.environ["LOCALAPPDATA"])
from backend.gpu_process import OLLAMA, launch_model


def app_window():
    found = []

    def visit(hwnd, _):
        # Browser tabs include a browser suffix. Only target the standalone window.
        if (
            win32gui.IsWindowVisible(hwnd)
            and win32gui.GetClassName(hwnd) == "Chrome_WidgetWin_1"
            and win32gui.GetWindowText(hwnd) == TITLE
        ):
            found.append(hwnd)

    win32gui.EnumWindows(visit, None)
    return next(iter(found), None)


class Runtime:
    def __init__(self, settings=None):
        self.pause_file = (settings or LOCAL / "Momentum") / "ai-paused"
        self.paused = self.pause_file.exists()
        self.health = server.InferenceHealth()
        self.lock = threading.RLock()
        self.job = self.window = None
        self.active = 0
        self.deadline = 0

    def set_paused(self, value):
        with self.lock:
            if value:
                self.paused = True
                self.stop()
                self.pause_file.parent.mkdir(parents=True, exist_ok=True)
                self.pause_file.touch()
            else:
                self.pause_file.unlink(missing_ok=True)
                self.paused = False
            self.health.reset()
            return {"paused": self.paused}

    def status(self):
        # Read the local inventory without starting Ollama. Validate with /api/tags before inference.
        root = Path(os.environ.get("OLLAMA_MODELS") or Path.home() / ".ollama/models")
        models = []
        library = root / "manifests/registry.ollama.ai"
        if Path(OLLAMA).exists():
            for manifest in library.glob("*/*/*"):
                namespace, name, tag = manifest.relative_to(library).parts
                model = (
                    ("" if namespace == "library" else namespace + "/")
                    + name
                    + ":"
                    + tag
                )
                if manifest.is_file() and "cloud" not in model.lower():
                    models.append(model)
        return dict(
            models=sorted(models),
            connected=bool(models),
            desktop=True,
            awake=bool(self.job),
            paused=self.paused,
            retryAfter=self.health.wait(),
        )

    def start(self):
        with self.lock:
            if self.paused:
                raise server.Failure(
                    503,
                    "AI is paused by the owner. Offline planning remains available.",
                )
            if not self.job:
                self.job, host = launch_model()
                server.OLLAMA = "http://" + host
            self.active += 1
            owner = self.job
        for _ in range(100):
            if owner is not self.job:
                raise ConnectionError("Coach stopped")
            try:
                server.local_models()
                return owner
            except OSError:
                time.sleep(0.1)
        self.release(owner)
        raise ConnectionError("Could not start Ollama")

    def usage(self, owner):
        """Take a job-only snapshot without starting a sampler or loading a model."""
        with self.lock:
            if not owner or self.job is not owner:
                return None
            totals = win32job.QueryInformationJobObject(
                owner, win32job.JobObjectBasicAccountingInformation
            )
            cpu = (totals["TotalKernelTime"] + totals["TotalUserTime"]) / 1e7
            size = 0
            for pid in win32job.QueryInformationJobObject(
                owner, win32job.JobObjectBasicProcessIdList
            ):
                try:
                    handle = win32api.OpenProcess(0x410, False, pid)
                    try:
                        size += win32process.GetProcessMemoryInfo(handle)[
                            "WorkingSetSize"
                        ]
                    finally:
                        handle.Close()
                except (OSError, pywintypes.error):
                    continue
            return cpu, round(size / 2**20)

    def release(self, owner):
        with self.lock:
            if self.job is owner:
                self.active -= 1
                self.deadline = time.monotonic() + 90

    def stop(self):
        with self.lock:
            if self.job:
                self.job.Close()
                self.job = None
            self.active = 0

    def stop_if_idle(self):
        with self.lock:
            if not self.active:
                self.stop()

    def minimize(self):
        if self.window and win32gui.IsWindow(self.window):
            win32gui.PostMessage(
                self.window, win32con.WM_SYSCOMMAND, win32con.SC_MINIMIZE, 0
            )

    def quit(self):
        if self.window and win32gui.IsWindow(self.window):
            win32gui.PostMessage(self.window, win32con.WM_CLOSE, 0, 0)


def main():
    existing = app_window()
    if existing:
        win32gui.ShowWindow(existing, win32con.SW_RESTORE)
        try:
            win32gui.SetForegroundWindow(existing)
        except Exception:
            pass
        return
    browser = next(
        (
            root / sub
            for sub in (
                "Google/Chrome/Application/chrome.exe",
                "Microsoft/Edge/Application/msedge.exe",
            )
            for root in (
                Path(os.environ["ProgramFiles"]),
                LOCAL,
                Path(os.environ["ProgramFiles(x86)"]),
            )
            if (root / sub).exists()
        ),
        None,
    )
    if not browser:
        raise RuntimeError("Install Chrome or Microsoft Edge to open Momentum.")
    server.Handler.accounts = server.Accounts()
    runtime = server.Handler.runtime = Runtime()
    with server.ThreadingHTTPServer(("127.0.0.1", 8765), server.Handler) as http:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        try:
            subprocess.Popen(
                [str(browser), "--app=" + URL + "/?studio", "--window-size=1320,920"]
            )
            for _ in range(300):
                runtime.window = app_window()
                if runtime.window:
                    break
                time.sleep(0.1)
            if not runtime.window:
                raise RuntimeError("Could not find the Momentum app window.")
            while win32gui.IsWindow(runtime.window):
                with runtime.lock:
                    if (
                        runtime.job
                        and not runtime.active
                        and time.monotonic() >= runtime.deadline
                    ):
                        runtime.stop()
                time.sleep(0.4)
        finally:
            server.Handler.share.stop()
            runtime.stop()
            http.shutdown()
            # Desktop exit is the only automatic backup trigger.
            if (LOCAL / "MomentumRecovery" / "drive.json").is_file():
                try:
                    subprocess.run(
                        [
                            str(
                                Path(os.environ["SystemRoot"])
                                / "System32"
                                / "schtasks.exe"
                            ),
                            "/Run",
                            "/TN",
                            "Momentum - Encrypted backups",
                        ],
                        creationflags=subprocess.CREATE_NO_WINDOW,
                        timeout=5,
                        capture_output=True,
                    )
                except (OSError, subprocess.TimeoutExpired):
                    pass


def verify_package():
    """Exercise bundled assets and account storage without starting a listener."""
    import secrets
    from tempfile import TemporaryDirectory

    if any(not (server.ROOT / name).is_file() for name in server.ASSETS):
        raise RuntimeError("Missing packaged asset")
    with TemporaryDirectory() as folder:
        path = Path(folder) / "smoke.sqlite3"
        details = dict(name="sample", password=secrets.token_urlsafe(25))
        peer = "127.0.0.1"
        store = server.Accounts(path)
        token = store.enter("setup", details, peer, False)["token"]
        state = dict(version=1, profile={"name":"Sample"}, days={}, weights={"2026-01-01":68})
        store.handle("journal", dict(state=state,revision=0), token, False, peer)
        page = dict(day="2026-01-01", op="write", version="", body="sample entry")
        store.handle("diary", page, token, False, peer)
        reopened = server.Accounts(path)
        token = reopened.enter("login", details, peer, False)["token"]
        if reopened.handle("journal", {}, token, False, peer)["state"] != state:
            raise RuntimeError("Fitness record mismatch")
        if reopened.handle("diary", {"day":page["day"]}, token, False, peer)["body"] != page["body"]:
            raise RuntimeError("Journal record mismatch")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        try:
            verify_package()
        except Exception:
            sys.exit(1)
        sys.exit(0)
    try:
        main()
    except Exception as error:
        win32api.MessageBox(0, str(error), "Momentum", win32con.MB_ICONERROR)
