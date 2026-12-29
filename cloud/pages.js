const escapeText = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function page(
  signed,
  enabled,
  notice = "",
  answer = "",
  user = null,
  admin = false,
) {
  if (!signed)
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Momentum</title><link rel="stylesheet" href="/font.css"><link rel="icon" href="/buddy.svg">
  <style>*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:linear-gradient(150deg,#191c3a 10%,#544fa4 68%,#8fbcd5);font:15px/1.5 var(--ui-font, system-ui);color:#1c203f;padding:52px 18px 22px}main{background:#fff;border-radius:24px;box-shadow:0 16px 55px #14132d40;position:relative;padding:clamp(24px,6vw,38px);width:min(440px,100%)}img{position:absolute;right:20px;top:-44px;width:90px}strong{letter-spacing:.1em;text-transform:uppercase;color:#6556bc;font-size:11px}h1{font-size:30px;margin:14px 0 4px;letter-spacing:-.04em}p{margin:0 0 20px;color:#575e79}button{font:inherit;font-weight:650;width:100%;padding:14px;background:#604bd9;color:white;border:none;border-radius:13px;cursor:pointer}button:hover{background:#513cc4}small{display:block;margin-top:16px;color:#596179}p[role]{color:#b52b46}@media(prefers-color-scheme:dark){main{background:#1d2139;color:#fafaff}strong{color:#c7bbff}p,small{color:#c3c8dc}p[role]{color:#ffb3c2}}</style></head>
  <body><main><img src="/buddy.svg" alt=""><strong>Momentum · Home fitness</strong><h1>Welcome back</h1>
  <p>Sign in or create your account to start training.</p>
  ${notice ? '<p role="alert">' + escapeText(notice) + "</p>" : ""}
  <form method="post" action="/beta/login"><label style="display:flex;align-items:center;gap:8px;margin-bottom:12px"><input type="checkbox" name="profile" value="yes">Suggest my name from Google</label><button class="primary">Continue with Google</button></form>
  <small>Choose cloud sync or train in this tab. Your Personal data stays on your PC.</small></main></body></html>`;
  const form = enabled
    ? `<h1>Ask a question</h1><p>Get a short explanation or a workout idea.</p>
 <form action="/beta/ask" method="post"><label for="question">Your training question</label>
 <textarea id="question" name="question" maxlength="480" rows="4" required placeholder="How can I make wall push-ups easier?"></textarea>
 <p><small>Only the question you submit goes to Cloudflare Workers AI. Leave out private details. AI answers can be wrong.</small></p>
 <button class="primary">Send</button></form>
 <p><small>Up to 40 questions per day, shared site limit of 250. Resets at midnight UTC. Uses Gemma 4.</small></p>`
    : "<h1>Chat is offline</h1><p>Training sessions and the illustrated exercise library are available.</p>";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Momentum</title><link rel="stylesheet" href="/font.css"><link rel="stylesheet" href="/guest.css">
 <style>main{max-width:590px;margin:auto}textarea{width:100%;font:inherit;background:#202541;color:inherit;box-sizing:border-box;padding:14px;border-radius:16px;margin-top:8px}a{color:#cac2ff}article{overflow-wrap:anywhere;white-space:pre-wrap;background:#222642;padding:18px;border-radius:16px;margin-bottom:20px}button{width:100%}form{margin-bottom:14px}header{max-width:590px;margin:auto}</style>
 </head><body><header>${signed ? '<img width="48" height="48" alt="" src="/buddy.svg">' : ""}<strong>Momentum</strong><span>Cloud chat</span></header>
 <main>${signed ? '<a href="/">← Workouts</a>' : ""}
 ${admin ? '<a href="/beta/admin" style="float:right">Admin</a>' : ""}
${notice ? '<p role="alert">' + escapeText(notice) + "</p>" : ""}
 ${answer ? '<article aria-label="Chat reply">' + escapeText(answer.replace(/(\d)[ \t]*(?:[\u2013\u2014]|-{2})[ \t]*(?=\d)/g, "$1 to ").replace(/[ \t]*(?:[\u2013\u2014]|-{2})[ \t]*/g, " · ")) + "</article>" : ""}
 ${form}
 ${signed ? '<form action="/beta/logout" method="post"><button>Sign out on all beta devices</button></form>' : ""}
 ${user ? "<p>Account code <code>" + escapeText(user.code) + "</code></p>" : ""}
 <details><summary>Beta privacy</summary><p>Momentum stores a pseudonymous account ID, account code, creation date, access status and daily usage counters. Sign out to revoke sessions. Hourly cleanup removes expired session identifiers and previous-day usage counts. No question or answer is stored in our database. This beta has no access to Personal accounts.</p></details>
 </main></body></html>`;
}

export function adminPage(rows, after, gpu, total) {
  const cards = rows
    .slice(0, 25)
    .map(({ code, created, disabled }) => {
      const id = escapeText(code);
      return `<article>
    <h2><code>${id}</code> · ${disabled ? "Disabled" : "Active"}</h2>
    <p>Joined ${new Date(created * 1000).toISOString().slice(0, 10)}</p>
    <form action="/beta/admin" method="post">
    <input type="hidden" name="code" value="${id}">
    <button name="op" value="${disabled ? "enable" : "disable"}">${disabled ? "Restore access" : "Disable access"}</button></form>
    <details><summary>Delete account</summary>
    <p>Erases this cloud account, sessions and usage records. They can sign up again. To block sign-in, disable access instead.</p>
    <form action="/beta/admin" method="post">
    <input type="hidden" name="code" value="${id}">
    <label>Type ${id} to confirm<input name="confirm" pattern="${id}" required autocomplete="off"></label>
    <button name="op" value="delete">Delete permanently</button></form></details></article>`;
    })
    .join("");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Momentum</title><link rel="stylesheet" href="/font.css"><style>
 body{background:#15182d;color:#f3f2ff;font:1rem/1.5 var(--ui-font, system-ui);margin:24px auto;padding:0 16px;max-width:640px}a{color:#c9c2ff}article{padding:18px;background:#232843;border-radius:16px;margin:16px 0}h2{font-size:1.1rem;margin:0}button,input{min-height:46px;box-sizing:border-box;border:0;border-radius:10px;padding:8px 16px;font:inherit;width:100%;margin:6px 0}button{color:white;background:#6854d7;cursor:pointer}summary{cursor:pointer;padding:12px 0;color:#ffa8bf}details button{background:#af2850}p{color:#c8cce2}
 html{scroll-padding-top:80px}header{position:sticky;top:0;background:#15182d;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #343952}header a{padding:12px 0}h1{font-size:1.25rem;margin:0}
 </style></head><body><main><header><a href="/beta">← Momentum</a><h1>Admin</h1></header>
 <article><h2>AI usage today</h2><p>${total} of 250 app requests · resets at midnight UTC</p>
 <small>40 per account. Includes failed attempts and GPU-only chat. Cloudflare tracks its own usage separately.</small></article>
 ${gpu?.unavailable ? "<p>GPU controls temporarily unavailable.</p>" : gpu ? `<article><h2>GPU fallback</h2>
 <p role="status">${gpu.enabled ? "Enabled" : "Disabled"} · ${gpu.connected ? (gpu.busy ? "Processing" : "PC connected") : gpu.paired ? "PC offline" : "PC not paired"}</p>
 <p>${gpu.stats?.ok || 0} replies · ${gpu.stats?.failed || 0} failed or cancelled today</p>
 ${gpu.stats?.ms ? `<p>Last job · ${(gpu.stats.ms/1000).toFixed(1)} s</p>` : ""}
 ${gpu.stats?.vram ? `<small>Peak on this PC during the job · ${gpu.stats.vram} MiB VRAM · ${gpu.stats.load}% GPU (all apps)</small>` : ""}
 ${gpu.connected && gpu.enabled ? '<form method="post" action="/beta/admin"><button name="op" value="gpuTest">Test local GPU only</button></form>' : ""}
 <p>Only your admin account can use this PC. Choose your route in chat under AI privacy, limits &amp; routing. Disabling stops active inference.</p>
 <form method="post" action="/beta/admin"><button name="op" ${!gpu.paired && !gpu.enabled ? "disabled style=opacity:.55" : ""} value="${gpu.enabled ? "gpuOff" : "gpuOn"}">${gpu.enabled ? "Disable" : "Enable"} GPU fallback</button></form></article>` : ""}
 <h2>Members</h2>
 <p>Match the code on the member’s Cloud account screen. Disabling signs them out on every device.</p>
 ${cards || "<p>No other accounts here.</p>"}
 ${after ? '<a href="/beta/admin">First page</a>' : ""}
 ${rows.length > 25 ? '<a style="float:right" href="/beta/admin?after=' + rows[24].code + '">Next page →</a>' : ""}
 </main></body></html>`;
}
