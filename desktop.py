"""Windows launcher. The app owns only its HTTP listener and a private Ollama job."""

import os, socket, subprocess, threading, time, sys
from pathlib import Path
import pywintypes
import win32api, win32con, win32gui, win32job, win32process
from backend import server

URL = "http://127.0.0.1:8765"
TITLE = "Momentum"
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
        # Browser tabs include a browser suffix. Only target the standalone window.
        if (
            win32gui.IsWindowVisible(hwnd)
            and win32gui.GetClassName(hwnd) == "Chrome_WidgetWin_1"
            and win32gui.GetWindowText(hwnd) == TITLE
        ):
            found.append(hwnd)

    win32gui.EnumWindows(visit, None)
    return next(iter(found), None)


def isolated_worker():
    """Drop optional privileges and apply Windows no-write-up protection."""
    import win32security as sec

    work = LOCAL / "MomentumCoach"
    # Never relabel an existing directory. A reused worker must already be low-integrity.
    try:
        work.mkdir()
        created = True
    except FileExistsError:
        if not work.is_dir() or work.is_symlink() or work.is_junction():
            raise PermissionError("Invalid Coach workspace")
        created = False
    low = sec.ConvertStringSidToSid("S-1-16-4096")
    inherit = sec.SUB_CONTAINERS_AND_OBJECTS_INHERIT
    labels = sec.ACL()
    labels.AddMandatoryAce(
        sec.ACL_REVISION, inherit, sec.SYSTEM_MANDATORY_LABEL_NO_WRITE_UP, low
    )
    if created:
        sec.SetNamedSecurityInfo(
            str(work),
            sec.SE_FILE_OBJECT,
            sec.LABEL_SECURITY_INFORMATION,
            None,
            None,
            None,
            labels,
        )
    actual = sec.GetNamedSecurityInfo(
        str(work), sec.SE_FILE_OBJECT, sec.LABEL_SECURITY_INFORMATION
    ).GetSecurityDescriptorSacl()
    if not actual or not actual.GetAceCount() or actual.GetAce(0)[2] != low:
        raise PermissionError("Coach workspace is not low integrity")
    parent = sec.OpenProcessToken(
        win32api.GetCurrentProcess(),
        win32con.TOKEN_DUPLICATE
        | win32con.TOKEN_QUERY
        | win32con.TOKEN_ASSIGN_PRIMARY
        | win32con.TOKEN_ADJUST_DEFAULT,
    )
    try:
        token = sec.CreateRestrictedToken(parent, sec.DISABLE_MAX_PRIVILEGE, [], [], [])
    finally:
        parent.Close()
    sec.SetTokenInformation(token, sec.TokenIntegrityLevel, (low, 32))
    if sec.GetTokenInformation(token, sec.TokenIntegrityLevel)[0] != low:
        raise PermissionError("Coach process isolation failed")
    return token, work


def worker_environment(work, host):
    env = {
        k: os.environ[k]
        for k in (
            "SYSTEMROOT",
            "WINDIR",
            "PROGRAMFILES",
            "PROGRAMFILES(X86)",
            "PROGRAMDATA",
            "SYSTEMDRIVE",
            "NUMBER_OF_PROCESSORS",
            "PROCESSOR_ARCHITECTURE",
        )
        if k in os.environ
    }
    env.update(
        {
            k: str(work)
            for k in (
                "TEMP",
                "TMP",
                "USERPROFILE",
                "HOME",
                "APPDATA",
                "LOCALAPPDATA",
                "CUDA_CACHE_PATH",
            )
        }
    )
    env.update(
        OLLAMA_HOST=host,
        OLLAMA_NO_CLOUD="1",
        OLLAMA_NOPRUNE="1",
        OLLAMA_MODELS=os.environ.get("OLLAMA_MODELS")
        or str(Path.home() / ".ollama/models"),
        PATH=str(Path(OLLAMA).parent)
        + os.pathsep
        + str(Path(os.environ["SYSTEMROOT"]) / "System32"),
    )
    return env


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
                with socket.socket() as sock:
                    sock.bind(("127.0.0.1", 0))
                    port = sock.getsockname()[1]
                host = f"127.0.0.1:{port}"
                server.OLLAMA = "http://" + host
                token, work = isolated_worker()
                env = worker_environment(work, host)
                job = win32job.CreateJobObject(None, "")
                key = win32job.JobObjectExtendedLimitInformation
                limits = win32job.QueryInformationJobObject(job, key)
                limits["BasicLimitInformation"][
                    "LimitFlags"
                ] |= win32job.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
                win32job.SetInformationJobObject(job, key, limits)
                proc, thread, _, _ = win32process.CreateProcessAsUser(
                    token,
                    OLLAMA,
                    subprocess.list2cmdline([OLLAMA, "serve"]),
                    None,
                    None,
                    False,
                    subprocess.CREATE_NO_WINDOW | 4,
                    env,
                    str(work),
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


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        win32api.MessageBox(0, str(error), "Momentum", win32con.MB_ICONERROR)
