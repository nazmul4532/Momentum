"""Windows launcher. The app owns only its HTTP listener and a private Ollama job."""

import os, socket, subprocess, threading, time, sys
from pathlib import Path
import win32api, win32con, win32gui, win32job, win32process
from backend import server

URL = "http://127.0.0.1:8765"
TITLE = "Momentum · Training studio"
LOCAL = Path(os.environ["LOCALAPPDATA"])
OLLAMA = str(
    next(
        (
            p
            for p in [
                LOCAL / "Programs/Ollama/ollama.exe",
                Path(os.environ["ProgramFiles"]) / "Ollama/ollama.exe",
            ]
            if p.is_file()
        ),
        LOCAL / "Programs/Ollama/ollama.exe",
    )
)


def app_window():
    found = []

    def visit(hwnd, _):
        if win32gui.IsWindowVisible(hwnd) and win32gui.GetWindowText(hwnd).startswith(
            TITLE
        ):
            found.append(hwnd)

    win32gui.EnumWindows(visit, None)
    return next(iter(found), None)


class Runtime:
    def __init__(self):
        self.lock = threading.RLock()
        self.job = self.window = None
        self.active = 0
        self.deadline = 0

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
        )

    def start(self):
        with self.lock:
            if not self.job:
                with socket.socket() as sock:
                    sock.bind(("127.0.0.1", 0))
                    port = sock.getsockname()[1]
                host = f"127.0.0.1:{port}"
                server.OLLAMA = "http://" + host
                env = dict(os.environ, OLLAMA_HOST=host, OLLAMA_NO_CLOUD="1")
                job = win32job.CreateJobObject(None, "")
                key = win32job.JobObjectExtendedLimitInformation
                limits = win32job.QueryInformationJobObject(job, key)
                limits["BasicLimitInformation"][
                    "LimitFlags"
                ] |= win32job.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
                win32job.SetInformationJobObject(job, key, limits)
                proc, thread, _, _ = win32process.CreateProcess(
                    OLLAMA,
                    subprocess.list2cmdline([OLLAMA, "serve"]),
                    None,
                    None,
                    False,
                    subprocess.CREATE_NO_WINDOW | 4,
                    env,
                    None,
                    win32process.STARTUPINFO(),
                )
                try:
                    win32job.AssignProcessToJobObject(job, proc)
                    win32process.ResumeThread(thread)
                    self.job = job
                except Exception:
                    win32api.TerminateProcess(proc, 1)
                    raise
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
            # Ask the registered task for a final checkpoint, independent of the periodic trigger.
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


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        win32api.MessageBox(0, str(error), "Momentum", win32con.MB_ICONERROR)
