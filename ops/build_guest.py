"""Create a local, account-free demo. No network, user files or package installs."""

from pathlib import Path
from check_guest import ROOT

web = ROOT / "web"
guest = ROOT / "guest"
out = ROOT / "guest-build"
if out.is_symlink() or out.is_junction():
    raise SystemExit("Unsafe output directory")
out.mkdir(exist_ok=True)
files = {
    name: (guest / name).read_text(encoding="utf8").encode()
    for name in ("index.html", "guest.css", "guest.js")
}
files["buddy.svg"] = (web / "buddy.svg").read_text(encoding="utf8").encode()
parts = [
    (web / (module + ".js")).read_text(encoding="utf8")
    for module in ("guides", "movements", "atlas", "home", "figure")
]
data, split, _ = (
    (web / "training.js").read_text(encoding="utf8").partition("homeAtlas(catalog);")
)
if not split:
    raise SystemExit("Catalogue boundary changed")
parts.append(data + split)
files["library.js"] = "\n".join(parts).encode()
for name, content in files.items():
    dest = out / name
    if (
        dest.is_symlink()
        or dest.is_junction()
        or (dest.exists() and dest.stat().st_nlink != 1)
    ):
        raise SystemExit("Unexpected output link")
    dest.write_bytes(content)
print("Local demo built. Review files and run ops/check_guest.py separately.")
