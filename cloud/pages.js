import {termsDate, termsSections} from "../web/terms.mjs";
export const escapeText = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export const authStyle = `*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:linear-gradient(150deg,#191c3a 10%,#544fa4 68%,#8fbcd5);font:15px/1.5 var(--ui-font, system-ui);color:#1c203f;padding:52px 18px 22px}main{background:#fff;border-radius:24px;box-shadow:0 16px 55px #14132d40;position:relative;padding:clamp(24px,6vw,38px);width:min(440px,100%)}img{position:absolute;right:20px;top:-44px;width:90px}strong{letter-spacing:.1em;text-transform:uppercase;color:#6556bc;font-size:11px}h1{font-size:30px;margin:14px 0 4px;letter-spacing:-.04em}p{margin:0 0 20px;color:#575e79}button{font:inherit;font-weight:650;width:100%;padding:14px;background:#604bd9;color:white;border:none;border-radius:13px;cursor:pointer}summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:700}details[open]{margin-bottom:16px}h3{font-size:1rem;margin-bottom:5px}button:hover{background:#513cc4}a{color:inherit}small a{display:inline-block;padding:10px 3px}small{display:block;font-size:.875rem;margin-top:10px;color:#596179}p[role]{color:#b52b46}@media(prefers-color-scheme:dark){main{background:#1d2139;color:#fafaff}strong{color:#c7bbff}p,small{color:#c3c8dc}p[role]{color:#ffb3c2}}`;
export function signupPage(registration,email,error,version) {
  const back = registration
    ? `<form method="post" action="/beta/signup">
        <input type="hidden" name="registration" value="${registration}">
        <button class="cancel" name="action" value="cancel">← Back to sign in</button></form>`
    : '<a class="cancel" href="/beta">← Back to sign in</a>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>Momentum</title>
  <link rel="stylesheet" href="/font.css"><link rel="icon" href="/buddy.svg">
  <style>${authStyle}
  body{padding:12px;grid-template-columns:minmax(0,1fr)}
  main{width:min(540px,100%);max-height:calc(100dvh - 24px);display:flex;flex-direction:column;padding:12px clamp(16px,4vw,28px) 22px}
  header,.links{display:flex;align-items:center;justify-content:space-between;gap:6px}
  .cancel{background:transparent;color:inherit;width:auto;padding:10px 6px;margin-left:-6px;font-weight:650;text-decoration:none;border-radius:10px}
  .cancel:hover{background:#8273da20}
  img{position:static;width:44px;height:44px}
  h1{font-size:clamp(1.32rem,5vw,1.7rem);margin:6px 0 0}
  .identity{overflow-wrap:anywhere;font-size:.88rem;margin:0}
  h2{font-size:1rem;margin:0}.links a{font-size:.86rem;padding:12px 0}
  article{overflow-y:scroll;scrollbar-gutter:stable;scrollbar-color:#9689ee #8882;overscroll-behavior:contain;
    min-height:70px;max-height:19rem;padding:14px;border:1px solid #8885;border-radius:12px;background:#8273da0c}
  article::-webkit-scrollbar{width:9px}article::-webkit-scrollbar-thumb{background:#9689ee;border-radius:8px}
  article p{margin:0}article h3{margin:14px 0 2px;font-size:.96rem}
  article h3:first-child{margin-top:0}
  label{display:flex;align-items:center;gap:10px;min-height:48px;cursor:pointer;margin:6px 0;font-size:.92rem}
  input{accent-color:#6753db;width:22px;height:22px;flex:none;margin:0}
  @media(max-height:510px){
    body{padding:4px}main{padding:4px 16px 10px;max-height:calc(100dvh - 8px)}
    header{position:absolute;top:4px;left:16px}img{display:none}
    h1{margin-left:147px;font-size:1.1rem;min-height:32px}
    .links a{padding:6px 0}label{margin:0}button{padding:10px}
  }
  </style></head><body><main>
  <header>${back}<img src="/buddy.svg" alt=""></header>
  <h1>Create your account</h1>
  ${email?'<p class="identity">'+escapeText(email)+'</p>':""}
  <div class="links"><h2 id="termsHeading">Terms of Use</h2>
  <a href="/privacy" target="_blank" rel="noopener">Privacy policy ↗</a></div>
  <article tabindex="0" aria-labelledby="termsHeading">
  ${termsSections(true).map(([heading,copy])=>`<h3>${escapeText(heading)}</h3><p>${escapeText(copy)}</p>`).join("")}
  <small>Revised ${termsDate}</small></article>
  <form method="post" action="${registration?"/beta/signup":"/beta/login"}" autocomplete="off">
  <input type="hidden" name="${registration?"registration":"termsVersion"}" value="${registration||version}">
  ${error?'<p role="alert">'+escapeText(error)+'</p>':""}
  <label><input type="checkbox" name="agree" value="yes" required>I’m 18 or older and have read and agree to the Terms of Use.</label>
  <button type="submit">${registration?"Create account":"Sign up with Google"}</button>
  </form></main></body></html>`;
}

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
  <style>${authStyle}
  main{text-align:center;padding:42px clamp(20px,6vw,36px) 12px}
  img{right:50%;transform:translateX(50%);width:96px;top:-52px}
  h1{margin:0;line-height:1.25}p{margin:6px 0 22px}
  .join{display:block;margin-top:10px;border:1px solid #8975e6;color:inherit;text-decoration:none;font-weight:650;padding:11px;border-radius:13px}
  .join:hover{background:#8273da20}
  small a{padding:13px 3px}
  @media(max-width:360px){small{font-size:.78rem}}
  @media(max-height:440px){body{padding:8px;grid-template-columns:minmax(0,1fr)}main{padding:14px 18px 0}img{display:none}p{margin:3px 0 12px}small{margin:0}}
  </style></head>
  <body><main><img src="/buddy.svg" alt=""><h1>Momentum</h1>
  <p>Workouts, habits and your journal</p>
  ${notice ? '<p role="alert">' + escapeText(notice) + "</p>" : ""}
  <form method="post" action="/beta/login"><button class="primary">Continue with Google</button></form>
  <a class="join" href="/beta/join">Sign up</a>
  <small><a href="/terms">Terms of Use</a> · <a href="/privacy">Privacy policy</a> · <a href="/beta/help">Help</a></small></main></body></html>`;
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
 <p><a href="/privacy">Privacy policy</a> · <a href="/terms">Terms of Use</a></p>
 </main></body></html>`;
}

// Public without a session. Keep this page independent of account and AI services.
const privacy = [
  ["Who operates Momentum", "The Momentum Cloud site owner operates this fitness service and manages accounts. Momentum Cloud is for adults aged 18 and over. Personal runs separately on its host PC."],
  ["Google sign-in", "Google supplies an account identifier, verified email when available and profile information. We use a derived identifier to recognize you, encrypt the email for account administration and support, and use given and family names to suggest an editable profile. First-time signup uses a temporary encrypted cookie for up to 15 minutes. When you join we store an account code, creation time, access status and the accepted terms version and time. We do not request your birth date. App sign-in does not grant access to Gmail messages or Drive files."],
  ["Cookies and security", "Essential cookies protect the Google sign-in flow, pass short-lived profile suggestions and keep you signed in for up to eight hours. We use request information such as IP addresses for abuse prevention. Daily usage counters enforce limits. Our service event log covers approximately 48 hours of operational data. Operational alerts go to the administrator."],
  ["Your records", "Cloud sync stores your profile, preferences, workouts, notes, habits, check-ins, weight, journal revisions and saved memories when you use those features. These records can reveal health information. Leave optional fields blank if you prefer. Tab-only progress can disappear on reload. Tab-only mode still uses an account, security checks, support storage and any online features you choose."],
  ["AI and speech", "Cloudflare processes AI requests. Context can include recent questions, the last AI reply, training preferences, available weights, workout constraints, buddy settings, enabled memories and, if enabled, goal names and energy. Journal text and body weight logs are excluded from automatic prompts. Anything you type into chat can be processed. Your browser may send speech to its voice service."],
  ["Optional AI fallback", "When offered, members can allow the site owner’s PC to process the same request and context if Cloud AI fails. The owner could read that text. Choose Cloud only in Chat tools under AI privacy to stop future fallback. You can use the trackers without asking AI."],
  ["Hosting and access", "Cloudflare hosts the service and database. Service providers and the operator may process records outside your country. Synced content is encrypted using service-controlled keys. The operator can technically decrypt it. We do not sell Google user data or use it for advertising."],
  ["Retention and recovery", "Account records persist until deletion. Disabling access and signing out leave records in place. Saved content remains until replaced, removed or the account is deleted. We keep up to three recent encrypted snapshots per managed location, including a private Google Drive folder. Unchanged snapshots can persist longer. Deleted data can remain in backups until rotation and in provider recovery systems. Keep your own exports secure."],
  ["Requests and complaints", "Sign in and open Help center → Contact us → Privacy to request access, correction, a copy, withdrawal of consent or review of a concern. Choose Delete my account for deletion. The administrator reviews requests and may verify identity. Only the latest support thread is kept, even in tab-only mode, until replaced or 30 days after its last update. The admin sees your message and verified email. Check the same form for replies. If locked out, open Help from sign-in. Signed-out requests are encrypted and kept separately for 14 days. The admin sees the request and anyone with your private ticket code can view the reply. Never send passwords or login codes."],
  ["Google access", "You can remove Momentum in your Google Account’s third-party connections. This does not delete your Momentum records. Request deletion before disconnecting if you want both. We will update this notice when practices change and seek fresh permission where required."]
];

export function policyPage(isPrivacy) {
  const heading = isPrivacy ? "Privacy policy" : "Terms of Use";
  const rows = isPrivacy ? privacy : termsSections(true);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>Momentum</title>
  <link rel="stylesheet" href="/font.css">
  <style>body{color-scheme:light dark;font:1rem/1.6 var(--ui-font,system-ui);margin:auto;max-width:44rem;padding:1.5rem}h1{line-height:1.2}h2{font-size:1.16rem;margin:1.7rem 0 .3rem}p{margin:0}nav{display:flex;flex-wrap:wrap;gap:1rem}a{color:inherit;text-underline-offset:.2rem}</style></head>
  <body><nav><a href="/">Momentum</a><a href="/privacy">Privacy policy</a><a href="/terms">Terms of Use</a><a href="/beta/help">Help</a></nav>
  <main><h1>${heading}</h1><p>Revised ${termsDate}</p>
  ${rows.map(([title,body])=>`<h2>${escapeText(title)}</h2><p>${escapeText(body)}</p>`).join("")}</main></body></html>`;
}
