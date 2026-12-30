import {termsDate, termsSections} from "../web/terms.mjs";
export const escapeText = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const authStyle = `*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:linear-gradient(150deg,#191c3a 10%,#544fa4 68%,#8fbcd5);font:15px/1.5 var(--ui-font, system-ui);color:#1c203f;padding:52px 18px 22px}main{background:#fff;border-radius:24px;box-shadow:0 16px 55px #14132d40;position:relative;padding:clamp(24px,6vw,38px);width:min(440px,100%)}img{position:absolute;right:20px;top:-44px;width:90px}strong{letter-spacing:.1em;text-transform:uppercase;color:#6556bc;font-size:11px}h1{font-size:30px;margin:14px 0 4px;letter-spacing:-.04em}p{margin:0 0 20px;color:#575e79}button{font:inherit;font-weight:650;width:100%;padding:14px;background:#604bd9;color:white;border:none;border-radius:13px;cursor:pointer}summary{cursor:pointer;min-height:44px;padding:10px 0;font-weight:700}details[open]{margin-bottom:16px}h3{font-size:1rem;margin-bottom:5px}button:hover{background:#513cc4}a{color:inherit}small a{display:inline-block;padding:10px 3px}small{display:block;font-size:.875rem;margin-top:10px;color:#596179}p[role]{color:#b52b46}@media(prefers-color-scheme:dark){main{background:#1d2139;color:#fafaff}strong{color:#c7bbff}p,small{color:#c3c8dc}p[role]{color:#ffb3c2}}`;
export function signupPage(registration,email,error) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>Momentum</title>
  <link rel="stylesheet" href="/font.css"><link rel="icon" href="/buddy.svg">
  <style>${authStyle}
  main{width:min(570px,100%);padding-bottom:18px}h1{font-size:1.65rem}
  h2{font-size:1.1rem;margin-bottom:6px}h3{margin:16px 0 3px}
  article{font-size:.94rem;border-block:1px solid #8885;padding:4px 0 16px;margin:14px 0}
  article p{margin:0}label{display:flex;align-items:center;gap:12px;min-height:48px;cursor:pointer;margin:8px 0}
  input{accent-color:#6753db;width:22px;height:22px;flex:none;margin:0}
  .cancel,.cancel:hover{background:transparent;color:inherit;font-weight:500}
  .identity{overflow-wrap:anywhere;margin-bottom:8px}
  </style></head><body><main><img src="/buddy.svg" alt=""><strong>Momentum · Signup</strong>
  <h1>Create your account</h1>
  ${email?'<p class="identity">'+escapeText(email)+'</p>':""}
  <article><h2>Terms of Use</h2><p>Revised ${termsDate}</p>
  ${termsSections(true).map(([heading,copy])=>`<h3>${escapeText(heading)}</h3><p>${escapeText(copy)}</p>`).join("")}</article>
  <a href="/privacy" target="_blank" rel="noopener">Privacy policy ↗</a>
  <form method="post" action="/beta/signup" autocomplete="off">
  <input type="hidden" name="registration" value="${registration}">
  ${error?'<p role="alert">'+escapeText(error)+'</p>':""}
  <label><input type="checkbox" name="agree" value="yes" required>I’ve read and agree to the Terms of Use.</label>
  <button type="submit">Create account</button>
  <button class="cancel" type="submit" name="action" value="cancel" formnovalidate>Cancel and return to sign-in</button>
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
  <style>${authStyle}</style></head>
  <body><main><img src="/buddy.svg" alt=""><strong>Home fitness</strong><h1>Momentum</h1>
  <p>Plan workouts, track habits and keep a journal with optional AI coaching.</p>
  ${notice ? '<p role="alert">' + escapeText(notice) + "</p>" : ""}
  <form method="post" action="/beta/login"><button class="primary">Continue with Google</button></form>
  <small>New here? You’ll review the terms before joining.</small>
  <small>Google shares your name and verified email. The admin can see your email.</small>
  <small><a href="/terms">Terms of Use</a> · <a href="/privacy">Privacy policy</a></small></main></body></html>`;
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
  ["Who operates Momentum", "The Momentum Cloud site owner operates this fitness service and manages accounts. This notice covers the Cloud edition. Personal runs separately on its host PC."],
  ["Google sign-in", "Google supplies an account identifier, verified email when available and profile information. We use a derived identifier to recognize you, encrypt the email for account administration and support, and use given and family names to suggest an editable profile. First-time signup uses a temporary encrypted cookie for up to 15 minutes. When you join we store an account code, creation time, access status and the accepted terms version and time. App sign-in does not grant access to Gmail messages or Drive files."],
  ["Cookies and security", "Essential cookies protect the Google sign-in flow, pass short-lived profile suggestions and keep you signed in for up to eight hours. We use request information such as IP addresses for abuse prevention. Daily usage counters enforce limits. Our service event log covers approximately 48 hours of operational data. Aggregate alerts can be sent to the operator through Microsoft Teams."],
  ["Your records", "Cloud sync stores your profile, preferences, workouts, notes, habits, check-ins, weight, journal revisions and saved memories when you use those features. These records can reveal health information. Leave optional fields blank if you prefer. Tab-only progress can disappear on reload. Tab-only mode still uses an account, security checks, support storage and any online features you choose."],
  ["AI and speech", "Cloudflare processes AI requests. Context can include recent questions, the last AI reply, training preferences, available weights, workout constraints, buddy settings, enabled memories and, if enabled, goal names and energy. Journal text and body weight logs are excluded from automatic prompts. Anything you type into chat can be processed. Your browser may send speech to its voice service."],
  ["Optional AI fallback", "When offered, members can allow the site owner’s PC to process the same request and context if Cloud AI fails. The owner could read that text. Choose Cloud only in Chat tools under AI privacy to stop future fallback. You can use the trackers without asking AI."],
  ["Hosting and access", "Cloudflare hosts the service and database. Service providers and the operator may process records outside your country. Synced content is encrypted using service-controlled keys. The operator can technically decrypt it. We do not sell Google user data or use it for advertising."],
  ["Retention and recovery", "Account records persist until deletion. Disabling access and signing out leave records in place. Saved content remains until replaced, removed or the account is deleted. We keep up to three recent encrypted snapshots per managed backup location. Unchanged snapshots can persist longer. Deleted data can remain in backups until rotation and in provider recovery systems. Keep your own exports secure."],
  ["Requests and complaints", "Sign in and open Help center → Contact us → Privacy to request access, correction, a copy, withdrawal of consent or review of a concern. Choose Delete my account for deletion. The administrator reviews requests and may verify identity. Only the latest support thread is kept, even in tab-only mode, until replaced or 30 days after its last update. The admin sees your message and verified email. Check the same form for replies. Never send passwords or login codes."],
  ["Google access", "You can remove Momentum in your Google Account’s third-party connections. This does not delete your Momentum records. Request deletion before disconnecting if you want both. We will update this notice when practices change and seek fresh permission where required."]
];

export function policyPage(isPrivacy) {
  const heading = isPrivacy ? "Privacy policy" : "Terms of Use";
  const rows = isPrivacy ? privacy : termsSections(true);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>Momentum</title>
  <link rel="stylesheet" href="/font.css">
  <style>body{color-scheme:light dark;font:1rem/1.6 var(--ui-font,system-ui);margin:auto;max-width:44rem;padding:1.5rem}h1{line-height:1.2}h2{font-size:1.16rem;margin:1.7rem 0 .3rem}p{margin:0}nav{display:flex;flex-wrap:wrap;gap:1rem}a{color:inherit;text-underline-offset:.2rem}</style></head>
  <body><nav><a href="/">Momentum</a><a href="/privacy">Privacy policy</a><a href="/terms">Terms of Use</a></nav>
  <main><h1>${heading}</h1><p>Revised ${termsDate}</p>
  ${rows.map(([title,body])=>`<h2>${escapeText(title)}</h2><p>${escapeText(body)}</p>`).join("")}</main></body></html>`;
}
