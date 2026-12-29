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

#adminRouting{display:block;max-width:100%;width:100%;min-height:44px;margin:4px 0;padding:6px;font:inherit;font-size:16px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--ink)}
.cloudHint{display:block;padding:4px 16px;color:var(--muted);font-size:12px}
#syncLabel,.setupHelp{display:none!important}
.cloudNotice{font-size:12px;color:var(--muted);margin:0 0 14px}
"""
# Share installation metadata while excluding Personal scripts and styles.
head = re.findall(r'<(?:link rel="(?:manifest|apple-touch-icon|icon)"|meta name="theme-color")[^>]+>', html)
if len(head) != 4:
    raise ValueError("Check shared app metadata")
html = html[:html.index('<link rel="stylesheet"')] + """
<link rel="stylesheet" href="/momentum.css">
""" + "\n".join(head).replace('href="buddy.svg"', 'href="/buddy.svg"') + """
<script defer src="/momentum.js"></script>
""" + html[html.index("</head>"):]
html = html.replace('class="locked"', 'class="locked" data-member="__CODE__" data-hints="__HINTS__" data-relay="__RELAY__" data-coach="__AI__" data-admin="__ADMIN__" data-until="__UNTIL__"')
html = html.replace("Reload PC version","Reload cloud version").replace("Local & private","Momentum Cloud").replace("Saved on PC","Loading…")
html = html.replace('<div id="content">','<p id="cloudNotice" class="cloudNotice" hidden>Tab only · Reloading clears progress. <button class="link" id="enableCloud">Sync my progress</button></p><div id="content">')
html = html.replace("Account &amp; security","Cloud account").replace("local AI","cloud AI")
parts = ["(async()=>{", (root/"cloud/browser.js").read_text(encoding="utf8"), (root/"cloud/sync.js").read_text(encoding="utf8")]
modules = """studio guides planner session movements atlas home figure angles motion library
weight checkins cats companion sound music profile habits personal training views editor
coach-tools analytics coach replan schedule diary app""".split()
for module in modules:
    text = web(module+".js")
    if module == "studio":
        menu = web("phone.js")
        sync = menu[:menu.index('async function phoneLink(')].replace('}, 6000);','}, 120000);').replace('saveStatus("Saved on PC");','saveStatus(synced ? "Synced" : "This tab only");').replace('reconnect to PC','check connection').replace('PC disconnected','Sync unavailable')
        text += "\n"+sync+"\n"+menu[menu.index("async function signOut("):]
    if module == "diary":
        text=text.replace('"Saved on PC"', '(synced ? "Synced" : "Saved in this tab")').replace("on the PC","in the cloud").replace("Autosaved to your account in the cloud.",'$'+'{synced?"Encrypted and synced to your cloud account.":"Stored only in this tab."}')
    if module == "personal":
        text=text.replace("${buddyName()} uses memories you save.","Cloudflare AI receives enabled memories.").replace("${buddyName()} uses recent training.","Your workouts inform the built-in planner.")

    if module == "training":
        text = text.replace("...profileNames(p),", "...profileNames(p), gpuFallback: p.gpuFallback === true,")
        text = text.replace('model: "",\n      mode: "offline"', 'model: cloudAI?"Gemma 4":"",\n      mode: cloudAI?"ai":"offline"')
    if module == "views":
        text = text[:text.index('<label>Ollama model')]+'<p class="coachPrivacy">Gemma 4 selects workout blocks. Momentum checks each preview against your equipment.</p>'+text[text.index('$'+'{qualityPanel()}'):]
        text = text.replace("Edit on one device at a time. Exports include saved memories in plain text. Your Journal stays separate from exports and resets.","Exports are plain text. Keep them private.")
    if module == "coach":
        text = text.replace('    !!aiBlock() ||\n    state.profile.mode === "offline" ||','    safe || feedback ||\n    state.profile.mode === "offline" ||')
    if module == "app":
        text = text.replace('$("#adminTab").hidden = typeof ownerPC === "undefined" || !ownerPC;', '$("#adminTab").hidden = document.body.dataset.admin !== "yes";')
    text = text.replace("Manage report access in ${buddyName()}’s preferences. Journal entries stay private.","Cloudflare AI receives your request, buddy name and training preferences. Reports and journal entries stay out of the prompt.")
    text = text.replace("Your private Journal stays separate. ","").replace("Select a local model to chat.","Enable cloud AI to chat.")
    parts.append(text.replace("Local AI (Ollama)","Cloud AI (Gemma 4)").replace("local AI","cloud AI").replace("Local AI","Cloud AI").replace('"Saved on PC"','(synced?"Synced":"Saved in this tab")'))
parts.append("""installCloudUI();
})().catch(error=>{
 const gate=document.getElementById("gate");
 if(gate){
  gate.innerHTML='<section class="login"><h1>Unable to load Momentum</h1><p role="alert">Your saved data hasn’t been replaced. Check your connection and try again.</p><button class="primary">Retry</button></section>';
  gate.querySelector("button").onclick=()=>location.reload();
 }
 console.error(error.name);
});""")
files = {
    "index.html": html.encode(), "momentum.css": css.encode(),
    "momentum.js": "\n;\n".join(parts).encode(),
    "guest.css": (root/"guest/guest.css").read_bytes(),
    **{name:(root/"web"/name).read_bytes() for name in ("font.css","nunito-sans.woff2","OFL.md","buddy.svg","trail.svg","Paw-Power-Loop.wav","app192.png","app512.png","app.webmanifest")},
}
files["worker.js"] = web("worker.js").replace("Reconnect to Momentum","Reconnect to Momentum Cloud").replace("Check Tailscale and enable HTTPS phone access on your PC.","Check your internet connection.").encode()
if any(p.name not in files or p.is_symlink() or not p.is_file() or p.stat().st_nlink != 1 for p in out.iterdir()):
    raise ValueError("Unexpected cloud output entry")
for name,data in files.items():
    (out/name).write_bytes(data)

print("Cloud UI built:", ", ".join(files))
