import { escapeText } from "./pages.js";

const tabs = {
  monitoring:["Monitoring","M2 12h5l3-8 4 16 3-8h5"],
  alerts:["Alerts","M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 3 4 0"],
  ai:["AI &amp; GPU","M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"],
  support:["Support","M4 5h16v11H9l-5 4V5z M8 9h8m-8 3h5"],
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

export function aiPanel(gpu,total,access="enabled") {
  const stats=gpu?.stats||{};
  return `<div class="grid"><article><h2>AI usage today</h2>
    <strong class="total">${total} <small>of 250 requests</small></strong>
    <progress value="${total}" max="250" aria-label="Daily AI requests"></progress>
    <p>40 per account · Resets at 6 AM Dhaka</p>
    <small>Includes failed attempts and PC requests. Provider limits are separate.</small>
    <h3>AI for all accounts · ${access}</h3>
    ${access==="unavailable" ? "" : `<form method="post" action="/beta/admin?tab=ai">
      <button name="op" value="${access==="paused"?"aiResume":"aiPause"}">${access==="paused"?"Resume":"Pause"} AI for everyone</button>
    </form><small>Pausing blocks new requests, including GPU fallback. Built-in plans still work.</small>`}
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
      <p>Members can opt in to PC fallback. Off stops active requests on the PC.</p>
      <button>Save access</button>
    </form>
    <form method="post" action="/beta/admin">
      ${access==="enabled"&&gpu.connected&&gpu.enabled?'<button class="secondary" name="op" value="gpuTest">Test local GPU only</button>':""}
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
nav{grid-template-columns:repeat(5,minmax(0,1fr));background:var(--panel);padding:5px;border-radius:16px;border:1px solid var(--line)}
nav a{justify-content:center;gap:9px;font-size:.95rem;color:var(--soft);border-radius:11px}
svg{width:20px;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.8}
nav a[aria-current],button{background:#6150d3;color:white}
a:hover,summary:hover{text-decoration:underline}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
main{display:grid;gap:14px;min-width:0;grid-template-columns:minmax(0,1fr)}
.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.ticket p{white-space:pre-wrap}.ticket textarea{display:block;width:100%;padding:10px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:10px;font:inherit}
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
 nav{grid-template-columns:1.4fr 1fr 1fr 1.12fr .9fr;gap:2px;padding:4px}nav a{min-width:0;white-space:normal;overflow-wrap:anywhere;flex-direction:column;gap:2px;min-height:56px;font-size:clamp(.68rem,3.2vw,.88rem)}
 .metrics{gap:5px}.metrics div{padding:9px 7px}.metrics small{font-size:.78rem}
 .metrics strong{font-size:1.25rem}button{width:100%}
}
.ruleHead,.rule summary{display:grid;grid-template-columns:1.15fr 1fr 1.65fr 112px;align-items:center;gap:12px}
.ruleHead{padding:9px 0;color:var(--soft);font-size:.85rem;font-weight:700}
.ruleHead span:last-child{text-align:right}
.rule{margin:0}
.rule summary{min-height:64px;color:var(--ink);font-weight:500;font-size:.92rem}
.rule summary::-webkit-details-marker{display:none}
.rule summary:hover{text-decoration:none;background:var(--bg)}
.rule summary b:before{content:"›";display:inline-block;color:var(--accent);width:14px}
.rule[open] summary b:before{transform:rotate(90deg)}
.rule .threshold{font-size:.85rem;color:var(--soft)}
.rule .pill{justify-self:end}
.rule .pill:before{content:"";width:7px;height:7px;margin-right:6px;border-radius:50%;display:inline-block;background:currentColor}
.rule .attention{color:#ffd48a}
@media(prefers-color-scheme:light){.rule .attention{color:#844900}}
.ruleBody{background:var(--bg);padding:12px 16px;border-radius:12px;margin-bottom:12px}
.ruleBody p{margin:4px 0 0;color:var(--ink)}
@media(max-width:760px){
 .ruleHead{display:none}
 .rule summary{grid-template-columns:minmax(0,1fr) auto;gap:4px 8px}
 .rule .pill{grid-row:1;grid-column:2}
 .rule .reading,.rule .threshold{grid-column:1/-1;margin-left:14px}
 .rule .reading:before{content:"Last check · ";color:var(--soft);font-size:.85rem}
 .rule .threshold:before{content:"Threshold · "}
}
.findMember,.member>summary{display:grid;gap:12px;align-items:center}
.findMember{grid-template-columns:minmax(0,1fr) auto auto;margin:12px 0}
.findMember input{min-width:0;max-width:none}
.findMember select{font:inherit;min-height:44px;background:var(--bg);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding-inline:10px}
.member{margin:0}
.member>summary{grid-template-columns:minmax(0,1fr) 160px 88px 85px;color:var(--ink);padding:9px 0;min-height:58px}
.member>summary::-webkit-details-marker{display:none}
.member>summary small{font-weight:500}
.member .pill{justify-self:start}
.member>summary:hover{text-decoration:none}
.member>summary:hover .manage{text-decoration:underline}
.manage{color:var(--accent);text-align:right}
.manage::after{content:" ›"}
.member[open] .manage::after{content:" ⌄"}
.memberActions{padding:10px 14px;margin-bottom:12px;border:1px solid var(--line);border-radius:12px}
.directory .pager{border-top:1px solid var(--line);padding-top:6px}
@media(max-width:700px){
 .findMember{grid-template-columns:minmax(0,1fr) auto;gap:4px 10px}
 .findMember input{grid-column:1/-1}
 .member>summary{grid-template-columns:minmax(0,1fr) auto;gap:5px 12px;padding:12px 0;font-size:.92rem}
 .member .pill{grid-column:2;grid-row:1;justify-self:end}
 .member>summary small{grid-column:1;grid-row:2}
}
@media(max-height:470px){header{position:static}:root{scroll-padding-top:8px}}
`;
