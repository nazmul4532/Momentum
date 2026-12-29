const escapeText = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function page(signed, enabled, notice = "", answer = "") {
  const login = `<h1>Train with Neko</h1>
 <p>Try a guided routine without an account, or sign in to ask a training question.</p>
 <form method="post" action="/beta/login"><button class="primary">Continue with Google</button></form>
 <p><small>Sign-in requests an account identifier only. Your session lasts 8 hours. No name, email, picture or workout history is saved.</small></p>`;
  const form = enabled
    ? `<h1>Ask Neko</h1><p>Get a short explanation or a workout idea.</p>
 <form action="/beta/ask" method="post"><label for="question">Your training question</label>
 <textarea id="question" name="question" maxlength="480" rows="4" required placeholder="How can I make wall push-ups easier?"></textarea>
 <p><small>Only the question you submit goes to Cloudflare Workers AI. Leave out private details. AI answers can be wrong.</small></p>
 <button class="primary">Ask cloud Coach</button></form>
 <p><small>Up to 5 questions per day, subject to the shared limit. Resets at midnight UTC. Built with Llama.</small></p>`
    : "<h1>Coach is offline</h1><p>Training sessions and the illustrated exercise library are available.</p>";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Momentum · Coach beta</title><link rel="stylesheet" href="/guest.css">
 <style>main{max-width:590px;margin:auto}textarea{width:100%;font:inherit;background:#202541;color:inherit;box-sizing:border-box;padding:14px;border-radius:16px;margin-top:8px}a{color:#cac2ff}article{overflow-wrap:anywhere;white-space:pre-wrap;background:#222642;padding:18px;border-radius:16px;margin-bottom:20px}button{width:100%}form{margin-bottom:14px}header{max-width:590px;margin:auto}</style>
 </head><body><header><img width="48" height="48" alt="" src="/buddy.svg"><strong>Momentum</strong><span>Coach beta</span></header>
 <main><a href="/">← Guest workouts</a>
 ${notice ? '<p role="alert">' + escapeText(notice) + "</p>" : ""}
 ${answer ? '<article aria-label="Coach reply">' + escapeText(answer) + "</article>" : ""}
 ${signed ? form : login}
 ${signed ? '<form action="/beta/logout" method="post"><button>Sign out on all beta devices</button></form>' : ""}
 <details><summary>Beta privacy</summary><p>Momentum keeps a pseudonymous ID for your session and daily usage counters. Sign out to revoke sessions. Hourly cleanup removes expired session identifiers and previous-day usage counts. No question or answer is stored in our database. This beta has no access to Personal accounts.</p></details>
 </main></body></html>`;
}
