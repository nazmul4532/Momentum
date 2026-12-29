"""Constrained weekly programming. The model chooses allowed blocks for each slot."""

import json
from datetime import date, timedelta

BLOCKS = {
    "strength": [
        "foundation",
        "supported",
        "bodyweight",
        "gentle",
        "mat",
        "dumbbells",
        "stability",
        "standing",
        "freehand",
        "lightweights",
        "legday",
        "armday",
        "coreday",
    ],
    "cardio": ["walk", "bike", "mix", "lowimpact"],
    "easy": ["mobility", "stroll", "rest"],
    "rest": ["rest"],
}


def week_request(data):
    minutes = max(10, min(30, int(data["minutes"])))
    count = max(1, min(3, int(data["strength"])))
    strength = {1: [0], 2: [0, 3], 3: [0, 2, 4]}[count]
    kinds = [
        (
            "strength"
            if n in strength
            else (
                "cardio"
                if n in (1, 4 if count == 2 else 3)
                else "rest" if n == 6 else "easy"
            )
        )
        for n in range(7)
    ]
    dates = None
    slots = data.get("slots")
    if slots is None and data.get("start"):
        start = date.fromisoformat(str(data["start"]))
        if start > date.max - timedelta(days=6):
            raise ValueError("Invalid week start")
        dates = [(start + timedelta(days=i)).isoformat() for i in range(7)]
    if slots is not None:
        if not isinstance(slots, list) or not 1 <= len(slots) <= 21:
            raise ValueError("Invalid schedule length")
        dates = []
        kinds = []
        for slot in slots:
            if not isinstance(slot, dict) or slot.get("kind") not in BLOCKS:
                raise ValueError("Invalid slot")
            dates.append(date.fromisoformat(str(slot.get("date"))).isoformat())
            kinds.append(slot["kind"])
        if dates != sorted(set(dates)):
            raise ValueError("Dates must be unique and ordered")
    blocks = BLOCKS.copy()
    memory = data.get("memory")
    style = memory.get("trainingStyle") if isinstance(memory, dict) else None
    if isinstance(style, dict):
        if style.get("gear") == "Freehand only":
            blocks.update(
                strength=["freehand", "mat", "legday", "coreday"],
                cardio=["lowimpact"],
                easy=["mobility", "rest"],
            )
        elif style.get("gear") == "Dumbbells":
            blocks["strength"] = [
                "lightweights",
                "dumbbells",
                "foundation",
                "armday",
                "legday",
                "coreday",
            ]
        equipment = style.get("equipment")
        if isinstance(equipment, list):
            if "Dumbbells" not in equipment:
                blocks["strength"] = ["freehand", "mat", "legday", "coreday"]
            blocks["cardio"] = ["lowimpact"]
            if "Treadmill" in equipment:
                blocks["cardio"].append("walk")
            else:
                blocks["easy"] = ["mobility", "rest"]
            if "Bike" in equipment:
                blocks["cardio"].append("bike")
            if "Bike" in equipment and "Treadmill" in equipment:
                blocks["cardio"].append("mix")
    if slots:
        blocks["strength"] = ["legday", "armday", "coreday"]
    allowed = {str(n): blocks[kind] for n, kind in enumerate(kinds)}
    schema = {
        "type": "object",
        "properties": {k: {"type": "string", "enum": v} for k, v in allowed.items()},
        "required": list(allowed),
        "additionalProperties": False,
    }
    system = (
        "Plan one week of beginner home workouts, in chronological order, day 0 through day 6. "
        "Choose one of the permitted blocks per day. Foundation uses dumbbells, supported uses a chair "
        "and light dumbbells, bodyweight requires no weights. Bike means stationary cycling, mix means "
        "walking and cycling. Lowimpact means marching and side steps. Mat trains on the floor. Standing avoids floor work. Freehand uses bodyweight only. Lightweights is full-body dumbbell strength. Legday, armday, and coreday are focused lower-body, dumbbell arm and abdominal sessions respectively. Use focused sessions only when requested. Stability uses supported movement. Dumbbells combines squats, rows, floor press, hip hinge and arm work. Gentle uses low-load chair and floor movements. Use the training memory to adapt the week. Prefer gentle if recent effort was hard. Alternate activities when possible and respect the preference. "
        "Return only the JSON object. No extra activity to compensate for missed days."
    )
    if slots:
        system = "Plan only the listed dates in order, starting at index 0. Rotate legday, armday and coreday on strength dates. Armday has an equipment-free variant. Use short easy recovery sessions between strength days. Follow the current request and training memory. Return only the JSON object."
    if data.get("adjustment"):
        system += (
            " Consider the before and after plans and why the user changed them. Adapt the remaining week without making up missed work. "
            "Keep changes confined to the requested dates when asked. Keep fixed days as context. Favor varied training and avoid consecutive strength days."
        )
    prompt = json.dumps(
        dict(
            allowed=allowed,
            dates=dates,
            targetMinutes=minutes,
            preference=str(data.get("preference", ""))[:600],
            previousWeek=str(data.get("recent", ""))[:1800],
            adjustment=str(data.get("adjustment", ""))[:1400],
            trainingMemory=str(data.get("memory", ""))[:1500],
        )
    )
    return system, prompt, schema


def week_result(result, schema):
    if not isinstance(result, dict) or result.keys() != schema["properties"].keys():
        raise ValueError("Unexpected schedule slots")
    blocks = [result[str(i)] for i in range(len(schema["properties"]))]
    if any(
        block not in schema["properties"][str(i)]["enum"]
        for i, block in enumerate(blocks)
    ):
        raise ValueError("Invalid week")
    return {"blocks": blocks}
