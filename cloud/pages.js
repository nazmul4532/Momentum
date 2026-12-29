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
  const login = `<h1>Train with Neko</h1>
 <p>Continue with Google to sign in or create your account.</p>
 <form method="post" action="/beta/login"><button class="primary">Continue with Google</button></form>
 <p><small>We use your Google account ID without saving your email. Sessions last 8 hours. Your workouts reset on reload.</small></p>`;
  const form = enabled
    ? `<h1>Ask Neko</h1><p>Get a short explanation or a workout idea.</p>
 <form action="/beta/ask" method="post"><label for="question">Your training question</label>
 <textarea id="question" name="question" maxlength="480" rows="4" required placeholder="How can I make wall push-ups easier?"></textarea>
 <p><small>Only the question you submit goes to Cloudflare Workers AI. Leave out private details. AI answers can be wrong.</small></p>
 <button class="primary">Ask cloud Coach</button></form>
 <p><small>Up to 5 questions per day, subject to the shared limit. Resets at midnight UTC. Built with Llama.</small></p>`
    : "<h1>Coach is offline</h1><p>Training sessions and the illustrated exercise library are available.</p>";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Momentum · Coach beta</title>${signed ? '<link rel="stylesheet" href="/guest.css">' : "<style>body{background:#15182d;color:#f3f2ff;font:1rem/1.5 system-ui;padding:clamp(12px,5vw,64px)}header{display:flex;gap:12px;align-items:center}header span{margin-left:auto;color:#c9c2ff}main{padding-top:8vh}button{background:#6953df;color:white;font:inherit;font-weight:600;border:0;border-radius:14px;min-height:52px;cursor:pointer}small,details{color:#cbcce3}summary{cursor:pointer}</style>"}
 <style>main{max-width:590px;margin:auto}textarea{width:100%;font:inherit;background:#202541;color:inherit;box-sizing:border-box;padding:14px;border-radius:16px;margin-top:8px}a{color:#cac2ff}article{overflow-wrap:anywhere;white-space:pre-wrap;background:#222642;padding:18px;border-radius:16px;margin-bottom:20px}button{width:100%}form{margin-bottom:14px}header{max-width:590px;margin:auto}</style>
 </head><body><header>${signed ? '<img width="48" height="48" alt="" src="/buddy.svg">' : ""}<strong>Momentum</strong><span>Coach beta</span></header>
 <main>${signed ? '<a href="/">← Workouts</a>' : ""}
 ${admin ? '<a href="/beta/admin" style="float:right">Admin</a>' : ""}
${notice ? '<p role="alert">' + escapeText(notice) + "</p>" : ""}
 ${answer ? '<article aria-label="Coach reply">' + escapeText(answer) + "</article>" : ""}
 ${signed ? form : login}
 ${signed ? '<form action="/beta/logout" method="post"><button>Sign out on all beta devices</button></form>' : ""}
 ${user ? "<p>Account code <code>" + escapeText(user.code) + "</code></p>" : ""}
 <details><summary>Beta privacy</summary><p>Momentum stores a pseudonymous account ID, account code, creation date, access status and daily usage counters. Sign out to revoke sessions. Hourly cleanup removes expired session identifiers and previous-day usage counts. No question or answer is stored in our database. This beta has no access to Personal accounts.</p></details>
 </main></body></html>`;
}

export function adminPage(rows, after) {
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
 <title>Admin · Momentum</title><style>
 body{background:#15182d;color:#f3f2ff;font:1rem/1.5 system-ui;margin:24px auto;padding:0 16px;max-width:640px}a{color:#c9c2ff}article{padding:18px;background:#232843;border-radius:16px;margin:16px 0}h2{font-size:1.1rem;margin:0}button,input{min-height:46px;box-sizing:border-box;border:0;border-radius:10px;padding:8px 16px;font:inherit;width:100%;margin:6px 0}button{color:white;background:#6854d7;cursor:pointer}summary{cursor:pointer;padding:12px 0;color:#ffa8bf}details button{background:#af2850}p{color:#c8cce2}
 </style></head><body><main><a href="/beta">← Account</a><h1>Admin</h1>
 <p>Match the code on the member’s Coach page. Disabling signs them out on every device.</p>
 ${cards || "<p>No other accounts here.</p>"}
 ${after ? '<a href="/beta/admin">First page</a>' : ""}
 ${rows.length > 25 ? '<a style="float:right" href="/beta/admin?after=' + rows[24].code + '">Next page →</a>' : ""}
 </main></body></html>`;
}
