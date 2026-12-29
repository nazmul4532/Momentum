"""Assemble only the shared browser UI, with a separate cloud adapter."""
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
out = root / "cloud-build"
out.mkdir(exist_ok=True)
if out.is_symlink() or out.is_junction():
    raise ValueError("Unsafe output")


def web(file):
    return (root/"web"/file).read_text(encoding="utf-8-sig")


html = web("index.html")
styles = re.findall(r'<link rel="stylesheet" href="([\w-]+\.css)"', html)
css = "\n".join(map(web, styles)) + """
.side-bottom{display:none!important}
.cloudHint{display:block;padding:4px 16px;color:var(--muted);font-size:12px}
#openDiary,#syncLabel,#dictate,.setupHelp,[data-personal="buddy"],#installApp{display:none!important}
.cloudNotice{font-size:12px;color:var(--muted);margin:0 0 14px}
"""
html = html[:html.index('<link rel="stylesheet"')] + """
<link rel="stylesheet" href="/momentum.css">
<link rel="icon" href="/buddy.svg">
<script defer src="/momentum.js"></script>
""" + html[html.index("</head>"):]
html = html.replace('class="locked"', 'class="locked" data-member="__CODE__" data-coach="__AI__" data-admin="__ADMIN__" data-until="__UNTIL__"')
html = html.replace("Local & private","Momentum Cloud").replace("Saved on PC","This tab only")
html = html.replace('<div id="content">','<p class="cloudNotice">Cloud beta · Progress resets on reload. Export from Profile to keep a copy.</p><div id="content">')
html = html.replace("Account &amp; security","Cloud account").replace("local AI","cloud AI")
parts = [(root/"cloud/browser.js").read_text(encoding="utf8")]
modules = """studio guides planner session movements atlas home figure motion library
checkins cats companion sound music profile personal training views editor
coach-tools analytics coach replan schedule app""".split()
for module in modules:
    text = web(module+".js")
    if module == "studio":
        menu = web("phone.js")
        text += "\n"+menu[menu.index("async function signOut("):]
    if module == "training":
        text = text.replace('model: "",\n      mode: "offline"', 'model: cloudAI?"Gemma 4":"",\n      mode: cloudAI?"ai":"offline"')
    if module == "views":
        text = text[:text.index('<label>Ollama model')]+'<p class="coachPrivacy">Chat sends only your question to Cloudflare AI. Workout previews use the built-in planner.</p>'+text[text.index('$'+'{qualityPanel()}'):]
        text = text.replace("Edit on one device at a time. Exports include saved memories in plain text. Your Journal stays separate from exports and resets.","Exports are plain text. Keep them private.")
    if module == "coach":
        text = text.replace('    !!aiBlock() ||\n    state.profile.mode === "offline" ||','    typeof cloudAI !== "undefined" ||\n    state.profile.mode === "offline" ||')
    if module in ("planner","schedule","replan"):
        text = text.replace('!aiBlock() && state.profile.mode === "ai" && state.profile.model','false')
    if module == "app":
        text = text.replace('$("#adminTab").hidden = typeof ownerPC === "undefined" || !ownerPC;', '$("#adminTab").hidden = document.body.dataset.admin !== "yes";')
    text = text.replace("Coach sees recent activity and dumbbell loads. Journals stay private. Manage report access in Coach preferences.","Workout plans use your current tab. Only your chat question is sent to Cloudflare AI.")
    text = text.replace("Your private Journal stays separate. ","").replace("Select a local model to chat.","Enable cloud AI to chat.")
    parts.append(text.replace("Local AI (Ollama)","Cloud AI (Gemma 4)").replace("local AI","cloud AI").replace("Local AI","Cloud AI").replace("Saved on PC","Saved in this tab"))
parts.append("installCloudUI();")
files = {
    "index.html": html.encode(), "momentum.css": css.encode(),
    "momentum.js": "\n;\n".join(parts).encode(),
    "guest.css": (root/"guest/guest.css").read_bytes(),
    **{name:(root/"web"/name).read_bytes() for name in ("buddy.svg","trail.svg","Paw-Power-Loop.wav")},
}
if any(p.name not in files or p.is_symlink() or not p.is_file() or p.stat().st_nlink != 1 for p in out.iterdir()):
    raise ValueError("Unexpected cloud output entry")
for name,data in files.items():
    (out/name).write_bytes(data)
print("Cloud UI built:", ", ".join(files))
