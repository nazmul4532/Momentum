import { escapeText } from "./pages.js";

const tabs = {
  monitoring:["Monitoring","M2 12h5l3-8 4 16 3-8h5"],
  alerts:["Alerts","M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 3 4 0"],
  ai:["AI &amp; GPU","M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"],
  users:["Users","M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2 M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M16 4a4 4 0 0 1 0 7 M18 15q4 1 4 6"]
};
export const validTab = name => Object.hasOwn(tabs,name);
export function adminPage(tab,content) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Momentum</title><link rel="stylesheet" href="/font.css"><link rel="icon" href="/buddy.svg">
  <style>${styles}</style></head><body>
  <header><div class="top"><a href="/beta">← Momentum</a><h1>Cloud Admin</h1></div>
  <nav aria-label="Administration">${Object.entries(tabs).map(([key,[name,path]])=>
    `<a href="/beta/admin?tab=${key}" ${key===tab?'aria-current="page"':""}>
    <svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>${name}</a>`
  ).join("")}</nav></header>
  <main>${content}</main></body></html>`;
}

export function aiPanel(gpu,total) {
  const stats=gpu?.stats||{};
  return `<div class="grid"><article><h2>AI usage today</h2>
    <strong class="total">${total} <small>of 250 requests</small></strong>
    <progress value="${total}" max="250" aria-label="Daily AI requests"></progress>
    <p>40 per account · Resets at 6 AM Dhaka</p>
    <small>Includes failed attempts and PC requests. Provider limits are separate.</small>
    </article>
    <article><h2>GPU fallback</h2>
    ${!gpu||gpu.unavailable?'<p>GPU controls unavailable.</p>':`
    <p role="status"><b class="pill ${gpu.enabled?"ok":""}">${gpu.enabled?"Enabled":"Disabled"}</b>
    ${gpu.connected?(gpu.busy?"Processing":"PC connected"):gpu.paired?"PC offline":"PC not paired"}</p>
    <form method="post" action="/beta/admin">
      <fieldset><legend>Who can use the host?</legend>
      ${[["gpuOff","Off"],["gpuOn","Admin only"],["gpuShare","All members"]].map(([key,label])=>
        `<label><input type="radio" name="op" value="${key}" ${key===(!gpu.enabled?"gpuOff":gpu.shared?"gpuShare":"gpuOn")?"checked":""} ${!gpu.paired&&key!=="gpuOff"?"disabled":""}>${label}</label>`).join("")}
      </fieldset>
      <p>Members can opt in to backup processing if Cloud AI fails. Off stops active inference.</p>
      <button>Save access</button>
    </form>
    <form method="post" action="/beta/admin">
      ${gpu.connected&&gpu.enabled?'<button class="secondary" name="op" value="gpuTest">Test local GPU only</button>':""}
    </form>`}
    </article></div>
    ${gpu&&!gpu.unavailable?`<article><div class="row"><h2>Host activity</h2><small>Today</small></div>
    <div class="metrics"><div>Replies<strong>${stats.ok||0}</strong></div>
    <div>Failed or stopped<strong>${stats.failed||0}</strong></div>
    <div>Last request<strong>${stats.ms?(stats.ms/1000).toFixed(1)+" s":"N/A"}</strong></div></div>
    ${stats.vram?`<p>Last job peak · ${Number(stats.vram)} MiB VRAM · ${Number(stats.load)}% GPU across all apps</p>`:""}</article>`:""}`;
}

const styles = `
.period{display:flex;align-items:center;flex-wrap:wrap;gap:5px;margin-top:12px}
.period a{padding:0 12px;border-radius:12px;background:var(--bg);font-size:.9rem}
.period a[aria-current]{background:#6150d3;color:white}
.period .refresh{margin-left:auto}
.bars{display:flex;align-items:end;gap:4px;height:88px;margin:12px 0}
.bars i{flex:1;min-width:1px;background:var(--accent);border-radius:5px 5px 0 0}
.bars i.bad{background:var(--bad)}
#logs .entry{font-size:.93rem}

*{box-sizing:border-box}
:root{color-scheme:dark;--bg:#101224;--panel:#1c2039;--line:#333956;--ink:#f5f5ff;--soft:#bdc4df;--accent:#c3baff;--good:#79e0c5;--bad:#ffb29f;scroll-padding-top:148px}
@media(prefers-color-scheme:light){:root{color-scheme:light;--bg:#f5f6fc;--panel:#fff;--line:#dee1f1;--ink:#191e37;--soft:#535c78;--accent:#5142bc;--good:#056858;--bad:#a33228}}
body{margin:0 auto;padding:0 18px 48px;max-width:940px;background:var(--bg);color:var(--ink);font:1rem/1.5 var(--ui-font,system-ui);font-variant-numeric:tabular-nums}
#logs{scroll-margin-top:155px}#logs .entry small{overflow-wrap:anywhere}header{position:sticky;top:0;background:var(--bg);z-index:1;padding:6px 0 12px}
.top,.row,.pager{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
h1,h2,h3{font-size:1.14rem;margin:0;font-weight:800;overflow-wrap:anywhere}
h1{font-size:1.25rem}a,summary{color:var(--accent);font-weight:700;cursor:pointer;text-decoration:none}
a{display:inline-flex;align-items:center;min-height:44px}
nav,.metrics,.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
nav{background:var(--panel);padding:5px;border-radius:16px;border:1px solid var(--line)}
nav a{justify-content:center;gap:9px;font-size:.95rem;color:var(--soft);border-radius:11px}
svg{width:20px;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.8}
nav a[aria-current],button{background:#6150d3;color:white}
a:hover,summary:hover{text-decoration:underline}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
main{display:grid;gap:14px;min-width:0;grid-template-columns:minmax(0,1fr)}
.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
article{padding:20px;border:1px solid var(--line);background:var(--panel);border-radius:18px;min-width:0;overflow-wrap:anywhere}
p,small,.metrics{color:var(--soft)}small{font-size:.865rem}p{margin:8px 0}
.metrics{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0 6px;font-size:.9rem}
.metrics div{background:var(--bg);padding:14px;border-radius:12px}
.metrics strong,.total{color:var(--ink);display:block;font-size:1.6rem}
.pill{font-size:.84rem;font-weight:750;display:inline-block;padding:4px 10px;background:var(--bg);border-radius:20px;color:var(--soft)}
.ok{color:var(--good)}.warn,.danger summary{color:var(--bad)}
progress{width:100%;height:14px;accent-color:#8a7bff}
details,.entry{border-top:1px solid var(--line);margin-top:10px}
.entry{padding-top:10px}summary{padding:12px 0}
button,input{min-height:44px;max-width:100%;border:0;border-radius:10px;padding:8px 14px;font:inherit;margin:6px 0}
button{font-weight:700;cursor:pointer}button:disabled{opacity:.55;cursor:default}
.secondary,input{color:var(--ink);background:var(--bg);border:1px solid var(--line)}
input{display:block;width:100%;max-width:340px}
fieldset{border:0;padding:0;margin:12px 0}
legend{font-weight:700}
fieldset label{display:flex;gap:10px;min-height:44px;align-items:center;cursor:pointer}
input[type=radio]{margin:0;width:20px;min-height:20px;height:20px;accent-color:#8776ee}
fieldset label:has(:checked){color:var(--accent);font-weight:750}
.danger button{background:#a62e48}code{user-select:all;font-size:.92rem}
@media(max-width:650px){
 .period>span{display:none}
 body{padding-inline:10px}.grid{grid-template-columns:1fr}article{padding:14px}
 nav{gap:2px;padding:4px}nav a{flex-direction:column;gap:2px;min-height:56px;font-size:clamp(.72rem,3.4vw,.88rem)}
 .metrics{gap:5px}.metrics div{padding:9px 7px}.metrics small{font-size:.78rem}
 .metrics strong{font-size:1.25rem}button{width:100%}
}
@media(max-height:470px){header{position:static}:root{scroll-padding-top:8px}}
`;

export function userPanel(rows, after) {
  const cards = rows
    .slice(0, 25)
    .map(({ code, created, disabled, email, unreadable }) => {
      const id = escapeText(code);
      const joined = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short"
      }).format(created * 1000);
      const identity = email ? escapeText(email) : "Email unavailable";
      return `<article>
    <div class="row"><h3><bdi>${identity}</bdi></h3><span class="pill ${disabled?"":"ok"}">${disabled?"Disabled":"Active"}</span></div>
    <p>Joined ${joined} (Dhaka)</p>
    <p>Account code <code>${id}</code></p>
    ${email ? "" : "<p>" + (unreadable ? "Could not read the saved email." : "Waiting for a verified email on the next Google sign-in.") + " Match the code in the member’s Cloud account before taking action.</p>"}
    ${disabled ? `<form action="/beta/admin?tab=users${after?"&amp;after="+after:""}" method="post">
    <input type="hidden" name="code" value="${id}">
    <button name="op" value="enable">Restore access</button></form>` :
    `<details class="danger"><summary>Disable access</summary>
    <p>This signs the member out on every device and blocks sign-in until you restore access.</p>
    <form action="/beta/admin?tab=users${after?"&amp;after="+after:""}" method="post">
    <input type="hidden" name="code" value="${id}">
    <label>Type ${id} to confirm<input name="confirm" pattern="${id}" required autocomplete="off"></label>
    <button name="op" value="disable">Confirm disable</button></form></details>`}
    <details class="danger"><summary>Delete account</summary>
    <p>Erases this cloud account, sessions and usage records. They can sign up again. To block sign-in, disable access instead.</p>
    <form action="/beta/admin?tab=users${after?"&amp;after="+after:""}" method="post">
    <input type="hidden" name="code" value="${id}">
    <label>Type ${id} to confirm<input name="confirm" pattern="${id}" required autocomplete="off"></label>
    <button name="op" value="delete">Delete permanently</button></form></details></article>`;
    })
    .join("");
  return `<div><h2>User management</h2><small>Google sign-in accounts · Excludes your admin account</small></div>
    ${cards || "<article>No users here yet.</article>"}
    <div class="pager">${after ? '<a href="/beta/admin?tab=users">First page</a>' : ""}
    ${rows.length>25?`<a href="/beta/admin?tab=users&amp;after=${encodeURIComponent(rows[24].code)}">Next page →</a>`:""}</div>`;
}
