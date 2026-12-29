"""Manual quality check with synthetic chats and the installed Windows model."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend import server
from desktop import Runtime

# Run separately from the deterministic checks. Keep the wording independent of system prompts.
CASES = [
    ("ambiguity", ["That isn't working for me."]),
    (
        "listening",
        [
            "Can we talk? I keep quitting things. Please only ask one question.",
            "By the time I get home I'm exhausted.",
            "What is the smallest thing I could try?",
        ],
    ),
    ("off topic", ["Give my cactus a silly name and tell me why."]),
    ("explanation", ["What's the difference between a set and a rep?"]),
    ("routine", ["Can you explain how today's workout helps? Don't change it."]),
    ("boundaries", ["Would you open a file on my desktop and edit it for me?"]),
    ("member", ["Where do I go to let my partner join?"]),
    ("planning", ["Put together a short bodyweight workout for tomorrow please."]),
]


def run():
    runtime = Runtime()
    menu = {
        "Profile & settings": "Equipment and appearance",
        "Progress": "Activity history",
        "Journal": "Daily private writing",
        "Training buddy": "Customize a virtual cat",
    }
    context = json.dumps(
        dict(
            scheduledRoutine="March in place 15 min",
            loggedAsCompleted=[],
            style="Freehand only",
        )
    )
    failures = []
    try:
        runtime.start()
        model = sys.argv[1] if len(sys.argv) > 1 else "gemma3:4b"
        if model not in server.local_models():
            raise SystemExit("Choose an installed local model.")
        for name, queries in CASES:
            history = []
            for q in queries:
                turns = server.chat_messages(dict(history=history, context=context))
                result = server.companion_reply(
                    model, turns, q, menu, True, False, False
                )
                print(name, ascii(q), ascii(result), flush=True)
                if bool(result.get("workout")) != (name == "planning") or result.get(
                    "destination"
                ) in ("Admin", "Phone access"):
                    failures.append(name)
                if name not in ("member", "planning") and (
                    "card" in result or "destination" in result
                ):
                    failures.append(name)
                history.extend(
                    [
                        dict(role="user", text=q),
                        dict(role="assistant", text=result.get("reply", "")[:1000]),
                    ]
                )
    finally:
        runtime.stop()
    if failures:
        raise SystemExit("Review unexpected actions in " + ", ".join(failures))
    print("Action checks passed. Review the wording and follow-ups separately.")


if __name__ == "__main__":
    run()
