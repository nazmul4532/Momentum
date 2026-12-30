import {termsDate, termsSections} from "../web/terms.mjs";
export const escapeText = (text) =>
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
  <style>*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:linear-gradient(150deg,#191c3a 10%,#544fa4 68%,#8fbcd5);font:15px/1.5 var(--ui-font, system-ui);color:#1c203f;padding:52px 18px 22px}main{background:#fff;border-radius:24px;box-shadow:0 16px 55px #14132d40;position:relative;padding:clamp(24px,6vw,38px);width:min(440px,100%)}img{position:absolute;right:20px;top:-44px;width:90px}strong{letter-spacing:.1em;text-transform:uppercase;color:#6556bc;font-size:11px}h1{font-size:30px;margin:14px 0 4px;letter-spacing:-.04em}p{margin:0 0 20px;color:#575e79}button{font:inherit;font-weight:650;width:100%;padding:14px;background:#604bd9;color:white;border:none;border-radius:13px;cursor:pointer}summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:700}details[open]{margin-bottom:16px}h3{font-size:1rem;margin-bottom:5px}button:hover{background:#513cc4}small{display:block;margin-top:16px;color:#596179}p[role]{color:#b52b46}@media(prefers-color-scheme:dark){main{background:#1d2139;color:#fafaff}strong{color:#c7bbff}p,small{color:#c3c8dc}p[role]{color:#ffb3c2}}</style></head>
  <body><main><img src="/buddy.svg" alt=""><strong>Momentum · Home fitness</strong><h1>Welcome back</h1>
  <details><summary>Terms of Use</summary><p>Revised ${termsDate}</p>
  ${termsSections(true).map(([heading,copy])=>`<h3>${escapeText(heading)}</h3><p>${escapeText(copy)}</p>`).join("")}</details>
  <p>By continuing, you agree to the Terms of Use. Google provides your name and verified email.</p>
  ${notice ? '<p role="alert">' + escapeText(notice) + "</p>" : ""}
  <form method="post" action="/beta/login"><button class="primary">Continue with Google</button></form>
  <small>The site admin can see your verified Google email to manage access, even if you train in this tab only.</small></main></body></html>`;
  const form = enabled
    ? `<h1>Ask a question</h1><p>Get a short explanation or a workout idea.</p>
 <form action="/beta/ask" method="post"><label for="question">Your training question</label>
 <textarea id="question" name="question" maxlength="480" rows="4" required placeholder="How can I make wall push-ups easier?"></textarea>
 <p><small>Only the question you submit goes to AI. Leave out private details. AI answers can be wrong.</small></p>
 <button class="primary">Send</button></form>
 <p><small>Up to 40 questions per day, shared site limit of 250. Resets at midnight UTC.</small></p>`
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
 <details><summary>Beta privacy</summary><p>Momentum stores an encrypted Google email for member administration, a pseudonymous account ID, account code, creation date, access status and daily usage counters. Sign out to revoke sessions. Hourly cleanup removes expired session identifiers and previous-day usage counts. No question or answer is stored in our database. This beta has no access to Personal accounts.</p></details>
 </main></body></html>`;
}
