"""Manual independent scheduler check from the configured backup PC. Read-only."""
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from ops.cloud_backup import execute

QUERY = """SELECT unixepoch()-checked AS age, status
FROM service_health WHERE name='scheduler' LIMIT 1"""


def check(run=execute):
    result = run(QUERY)
    if not result:
        return "missing"
    row = result[0]
    if row["status"] != "ok" or row["age"] < 0:
        return "unknown"
    return "overdue" if row["age"] > 2100 else "current"


if __name__ == "__main__":
    try:
        status = check()
    except Exception:
        status = "unreachable"
    print("Cloud scheduler:", status)
    raise SystemExit(0 if status == "current" else 1)
