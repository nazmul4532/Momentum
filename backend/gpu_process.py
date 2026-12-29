"""Launch a bounded local model process without inheriting account credentials."""
import os
import socket
import subprocess
from pathlib import Path
import win32api, win32con, win32job, win32process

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


def isolated_worker(public=False):
    """Drop optional privileges and apply Windows no-write-up protection."""
    import win32security as sec

    work = LOCAL / ("MomentumRelayModel" if public else "MomentumCoach")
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


def launch_model(public=False):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    host = f"127.0.0.1:{port}"
    token, work = isolated_worker(public)
    env = worker_environment(work, host)
    if public:
        env.update(OLLAMA_NUM_PARALLEL="1", OLLAMA_MAX_LOADED_MODELS="1",
                   OLLAMA_MAX_QUEUE="1", OLLAMA_KEEP_ALIVE="0")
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
        return job, host
    except Exception:
        win32api.TerminateProcess(proc, 1)
        raise
