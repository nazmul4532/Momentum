"""Weekly workout constraints and Tailscale identity."""

import json
import sys
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.planner import week_request, week_result
from backend.server import Handler

for count in (1, 2, 3):
    _, _, schema = week_request({"minutes": 20, "strength": count})
    sample = {k: v["enum"][0] for k, v in schema["properties"].items()}
    blocks = week_result(sample, schema)["blocks"]
    assert blocks.count("foundation") == count and blocks[-1] == "rest"
    assert all(blocks[i : i + 2] != ["foundation"] * 2 for i in range(6))
    sample["6"] = "foundation"
    try:
        week_result(sample, schema)
        raise AssertionError("Rest day constraint failed")
    except ValueError:
        pass

from backend.sharing import verified_addresses

status = {
    "BackendState": "Running",
    "Self": {"TailscaleIPs": ["100.80.1.2", "fd00::1"]},
    "CurrentTailnet": {"StableID": "home"},
}
assert verified_addresses(status, "home") == {"100.80.1.2"}
assert not verified_addresses(status, "other")
assert not verified_addresses(status, "")
assert not verified_addresses(dict(status, BackendState="Stopped"), "home")
print("PASS: tailnet pin and offline checks")
_, _, schema = week_request(
    {
        "minutes": 20,
        "strength": 3,
        "memory": {"trainingStyle": {"gear": "Freehand only", "quiet": True}},
    }
)
for entry in schema["properties"].values():
    assert not set(entry["enum"]).intersection(
        {"dumbbells", "lightweights", "foundation", "bike", "walk", "armday"}
    )
print("PASS: equipment restrictions in weekly model choices")
dates = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]
slots = [
    dict(date=d, kind=k)
    for d, k in zip(dates, ["strength", "cardio", "strength", "easy", "cardio"])
]
_, prompt, schema = week_request(dict(minutes=20, strength=3, slots=slots))
assert json.loads(prompt)["dates"] == dates
sample = {k: v["enum"][0] for k, v in schema["properties"].items()}
assert len(week_result(sample, schema)["blocks"]) == 5
for invalid in ([], slots[::-1], slots * 5, [dict(date="2027-02-30", kind="easy")]):
    try:
        week_request(dict(minutes=20, strength=3, slots=invalid))
    except ValueError:
        continue
    raise AssertionError("Invalid schedule accepted")
print("PASS: dated Gemma schedule and slot validation")

try:
    week_result({**sample, "unexpected": "rest"}, schema)
except ValueError:
    pass
else:
    raise AssertionError("Unexpected date accepted")

system, prompt, _ = week_request(dict(start="2026-12-30", minutes=20, strength=3))
assert json.loads(prompt)["dates"] == [
    "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02",
    "2027-01-03", "2027-01-04", "2027-01-05",
]
assert "Monday 0" not in system
