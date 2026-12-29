"""Check the proposed guest bundle locally. This script never deploys."""
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import sys

ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN = {"auth.js", "access.js", "phone.js", "studio.js", "diary.js", "worker.js"}
TYPES = {".html", ".css", ".js", ".svg", ".png", ".webmanifest"}


def review(folder, approved):
    if not approved or not {"index.html", "guest.js"} <= approved.keys():
        raise ValueError("No reviewed guest build. Keep staging local.")
    if not folder.is_dir() or folder.is_symlink() or folder.is_junction():
        raise ValueError("Expected a separate guest build directory.")
    files = list(folder.iterdir())
    if {entry.name for entry in files} != set(approved):
        raise ValueError("Guest files do not match the approved inventory.")
    for entry in files:
        if (
            entry.is_symlink()
            or entry.is_junction()
            or not entry.is_file()
            or entry.name.startswith(".")
            or entry.suffix.lower() not in TYPES
            or entry.name.lower() in FORBIDDEN
            or sha256(entry.read_bytes()).hexdigest() != approved[entry.name]
        ):
            raise ValueError("Unexpected or changed guest file: " + entry.name)


def check_examples():
    with TemporaryDirectory() as directory:
        folder = Path(directory)
        for name in ("index.html", "guest.js"):
            (folder / name).write_text("sample")
        approved = {p.name: sha256(p.read_bytes()).hexdigest() for p in folder.iterdir()}
        review(folder, approved)
        for name in ("guest.js", "family.sqlite3", "phone.js", ".env", "key.txt"):
            target = folder / name
            target.write_text("changed")
            try:
                review(folder, approved)
            except ValueError:
                pass
            else:
                raise AssertionError("Accepted an unreviewed change")
            if name == "guest.js":
                target.write_text("sample")
            else:
                target.unlink()
        review(folder, approved)
    print("PASS: isolated guest inventory and file changes")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        check_examples()
    else:
        try:
            review(ROOT / "guest-build", json.loads((ROOT / "guest-inventory.json").read_text()))
        except (OSError, ValueError, TypeError, AttributeError) as error:
            raise SystemExit(str(error))
        print("Guest files match review. No upload performed.")
