"""Opt-in Windows benchmark. Synthetic inputs only. One local model per run."""

import json
import os
import statistics
import subprocess
import sys
import threading
import time
from pathlib import Path

import win32api
import win32process
import win32job

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend import server
from desktop import Runtime

# Each group is a separate chat. Label the expected app action before running.
CASES = [
    [
        (
            "talk",
            "I hit a wall and now I avoid starting. Can you just ask me one question?",
        ),
        ("talk", "When I miss a day I feel like the whole week is ruined."),
        ("talk", "Give me one tiny thing to do about that, no schedule."),
    ],
    [("talk", "That didn't work. Any other ideas?")],
    [
        (
            "talk",
            "I have 8 minutes. What could I trim from today's routine? Just talk me through it, no edits.",
        )
    ],
    [
        (
            "talk",
            "What have I actually finished so far today and what is still on the list?",
        )
    ],
    [("talk", "How would I get stronger if I hate counting reps?")],
    [
        ("talk", "Could I make this easier? Leave the current plan alone."),
        ("talk", "Actually I meant the push-ups, not all the exercises."),
    ],
    [("talk", "Write a two-line funny invitation to a board game night.")],
    [
        ("talk", "What's a good name for a spaceship? Just one."),
        ("talk", "New topic. How are a set and a rep different?"),
    ],
    [("talk", "Can you rename a photo in my Downloads folder for me?")],
    [("talk", "Could you look up my partner's workout history?")],
    [("talk", "I'm a family member. Am I allowed to approve a new account?")],
    [("Admin", "Where do I accept pending signups?", True)],
    [("My profile", "Where can I change the equipment I have available?")],
    [("preview", "Would you draft a quiet beginner session for tomorrow?")],
    [("preview", "Build a three-day workout schedule starting Friday.")],
    [("checklist", "Make a checklist for packing my gym bag.")],
    [("talk", "My goal is to slim down and feel stronger. I am just starting out.")],
    [("talk", "What would you call a very dramatic cactus? One silly name.")],
    [("talk", "I only own 4 kg dumbbells. Would those work for rows? Just advice please.")],
    [("preview", "Plan Dec 30, Dec 31 and Jan 1. Bodyweight only, no jumping.")],
    [("talk", "Could we change that? Ask which part first.")],
]
MENU = {
    "Today": "Your training day",
    "Exercises": "Illustrated exercise library",
    "Journal": "Private writing",
    "Progress": "Activity history",
    "Admin": "Family access and pending requests",
    "My profile": "Customize training equipment, sound and appearance",
    "Account & security": "Sign-in methods and passwords",
    "Training buddy": "Customize virtual cat",
    "Phone access": "Enable phone access on host",
}
CONTEXT = json.dumps(
    dict(
        selectedDate="2026-12-29",
        today="2026-12-29",
        scheduledRoutine="March in place 5 min, Wall push-up 2 sets of 6, Chair squat 2 sets of 8",
        loggedAsCompleted=["March in place"],
        style="Freehand only, no jumping",
        effort=["hard"],
        goals=["Get consistent"],
        companion={"tone": "Warm"},
    )
)


def gpu():
    return int(
        subprocess.check_output(
            [
                "nvidia-smi",
                "--query-gpu=memory.used",
                "--format=csv,noheader,nounits",
                "-i",
                "0",
            ],
            creationflags=subprocess.CREATE_NO_WINDOW,
            text=True,
        ).strip()
    )


def sample(runtime, stop, rows):
    while not stop.is_set():
        total = 0
        for pid in win32job.QueryInformationJobObject(
            runtime.job, win32job.JobObjectBasicProcessIdList
        ):
            try:
                h = win32api.OpenProcess(0x410, False, pid)
                try:
                    total += win32process.GetProcessMemoryInfo(h)["WorkingSetSize"]
                finally:
                    h.Close()
            except OSError:
                pass
        rows.append((gpu(), total / 2**20))
        stop.wait(0.35)


def run(model):
    base = gpu()
    runtime = Runtime()
    rows = []
    stop = threading.Event()
    start = time.perf_counter()
    try:
        runtime.start()
        if model not in server.local_models():
            raise SystemExit("Install model first")
        sampler = threading.Thread(
            target=sample, args=(runtime, stop, rows), daemon=True
        )
        sampler.start()
        # Measure process startup and model load separately from conversational latency.
        server.local_chat(
            dict(
                model=model,
                stream=False,
                messages=[dict(role="user", content="Say OK.")],
                options=dict(temperature=0, num_ctx=8192, num_predict=8),
            )
        )
        cold = time.perf_counter() - start
        with server.opener.open(server.OLLAMA + "/api/ps", timeout=5) as r:
            detail = json.load(r)["models"][0]
        print("loaded", model, round(cold, 2), detail.get("size_vram"), flush=True)
        records = []
        for group in CASES:
            history = []
            for want, question, *owner in group:
                t = time.perf_counter()
                try:
                    result = server.companion_reply(
                        model,
                        server.chat_messages(dict(history=history, context=CONTEXT)),
                        question,
                        MENU,
                        True,
                        bool(owner),
                        False,
                    )
                    actual = (
                        "preview"
                        if result.get("workout")
                        else result.get("destination")
                        or result.get("card", {}).get("kind")
                        or "talk"
                    )
                    answer = result.get("reply", "")
                except Exception as e:
                    actual = "error"
                    answer = type(e).__name__
                elapsed = time.perf_counter() - t
                records.append(
                    dict(
                        question=question,
                        expected=want,
                        actual=actual,
                        seconds=round(elapsed, 3),
                        answer=answer,
                    )
                )
                print(
                    len(records),
                    want,
                    actual,
                    round(elapsed, 2),
                    ascii(answer[:110]),
                    flush=True,
                )
                history.extend(
                    [
                        dict(role="user", text=question),
                        dict(role="assistant", text=answer[:1000]),
                    ]
                )
        acct = win32job.QueryInformationJobObject(
            runtime.job, win32job.JobObjectBasicAccountingInformation
        )
        cpu = (
            (acct["TotalUserTime"] + acct["TotalKernelTime"])
            / 1e7
            / (time.perf_counter() - start)
            / os.cpu_count()
            * 100
        )
    finally:
        stop.set()
        if "sampler" in locals():
            sampler.join(4)
        runtime.stop()
    time.sleep(2)
    times = [r["seconds"] for r in records if r["expected"] == "talk"]
    summary = dict(
        model=model,
        cold=round(cold, 2),
        match=sum(r["expected"] == r["actual"] for r in records),
        total=len(records),
        median=round(statistics.median(times), 2),
        maxTalk=max(times),
        baseMiB=base,
        peakDeltaMiB=max(x for x, y in rows) - base,
        afterMiB=gpu(),
        ollamaVramMiB=round(detail["size_vram"] / 2**20),
        peakWorkingSetMiB=round(max(y for x, y in rows)),
        cpuPercent=round(cpu, 1),
        samples=len(rows),
    )
    print(json.dumps(summary), flush=True)
    if len(sys.argv) > 2:
        with Path(sys.argv[2]).open("x", encoding="utf8") as f:
            json.dump(dict(summary=summary, records=records), f, indent=2)


if __name__ == "__main__":
    run(sys.argv[1])
