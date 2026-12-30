import { relay } from "./relay.js";
// Operational counters only. Never pass URLs, request bodies, IDs or exceptions to storage.
const services = {"/denied":"Access","/beta/ask":"AI", "/beta/store":"Sync", "/beta/callback":"Sign-in"};
import {rules, slowMs, evaluateRules, highPriority, rulePanel} from "./alert-rules.js";
export {rules};
const now = () => Math.floor(Date.now()/1000);
const bucket = t => Math.floor(t/900)*900;
const stamp = t => new Date(t*1000).toLocaleString("en-GB", {
  timeZone:"Asia/Dhaka", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"
});
const first = (db, sql, ...args) => db.prepare(sql).bind(...args).first();
const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
const setHealth = (db,key,time,status) => db.prepare(
  "INSERT INTO service_health VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET checked=excluded.checked,status=excluded.status"
).bind(key,time,status);

// One best-effort sample per minute per isolate bounds writes on rejected routes.
let lastDenied = -1;
export function rejected(db,ctx,response) {
  const minute = Math.floor(now()/60);
  if (ctx?.waitUntil && lastDenied !== minute) {
    lastDenied = minute;
    ctx.waitUntil(record(db,"/denied",response,0).catch(()=>{}));
  }
  return response;
}

const routing = new WeakMap();
export function markHost(response,ok,ms) {
  routing.set(response,{ok,ms:Math.max(0,ms)});
  return response;
}
const reasons=new WeakMap();
export function explain(response,reason) {
  reasons.set(response,reason);
  return response;
}
const hints={
  G1:"Google sign-in cancelled or declined", C1:"Missing sign-in cookie", "1":"Incomplete or expired sign-in",
  G2:"Check Google client configuration", G3:"Google authorization grant rejected",
  G4:"Google token exchange failed", G5:"Missing identity token", G6:"Identity exchange failed",
  K1:"Signing keys timed out", K2:"Signing key unavailable", V1:"Identity claims rejected",
  V2:"Identity expired", V3:"Signature rejected", V4:"Invalid identity",
  PAUSED:"AI disabled or unavailable", BURST:"Short-term request limit", DAILY:"Daily allowance or session check failed",
  LOCAL:"GPU-only request unavailable", MODEL:"AI response unavailable after routing",
  WORKER:"Unhandled request error", HOST:"Host attempt failed", FALLBACK:"Host answered after cloud failure"
};
export function event(db,service,outcome,ms=0,t=now(),diagnostic=null) {
  return db.prepare("INSERT INTO service_log(time,service,outcome,ms,diagnostic) VALUES(?,?,?,?,?)")
    .bind(t,service,outcome,ms,diagnostic);
}
export async function record(db,path,response,ms,t=now()) {
  if (!Object.hasOwn(services,path)) return;
  const status=response.status;
  if (path!=="/denied" && status>=400 && status<500 && status!==429) return;
  const stage=path==="/beta/callback" ? response.headers.get("Location")?.split("/beta?retry=")[1] : null;
  // An interrupted flow is neither an outage nor evidence of recovery.
  const interrupted=status===303 && (stage==="1" || stage==="G1");
  const failed = status>=500 || (Boolean(stage) && !interrupted);
  const host=routing.get(response);
  const outcome=interrupted?(stage==="1"?"Incomplete":"Cancelled"):
    path==="/denied"?"Denied":status===429?"Limited":failed?"Failed":
    host?.ok?"Host reply":ms>slowMs?"Slow":"OK";
  const code=reasons.get(response)||stage;
  const diagnostic=String(status)+(Object.hasOwn(hints,code)?"/"+code:"");
  const events=[event(db,services[path],outcome,ms,t,diagnostic)];
  if(host) events.push(event(db,"GPU",host.ok?"OK":"Failed",host.ms,t));
  await db.batch([...events,db.prepare(`INSERT INTO service_metrics VALUES(?,?,1,?,?,?,?,?)
    ON CONFLICT(bucket,service) DO UPDATE SET requests=requests+1, errors=errors+excluded.errors,
    limited=limited+excluded.limited, duration=duration+excluded.duration, slow=slow+excluded.slow,
    local_ms=local_ms+excluded.local_ms`).bind(bucket(t),services[path],failed?1:0,status===429?1:0,
    ms,ms>slowMs?1:0,host?.ms||0)]);
}

const channels = env => ({
  email: Boolean(env.RESEND_API_KEY && env.ALERT_EMAIL),
  teams: Boolean(env.TEAMS_WEBHOOK)
});

const guidance = {
  host: ["GPU connection", "Check the helper and PC connection in AI & GPU."],
  failover: ["GPU failures", "Check host availability and recent failed requests."],
  security: ["Access rejections", "Review denied events in Monitoring for unusual bursts."],
  errors: ["Service failures", "Filter the service log by Issues to locate the failing service."],
  slow: ["Slow AI replies", "Review AI latency and host availability."],
  busy: ["Sustained GPU use", "Check host utilization and pause fallback if needed."],
  limits: ["Rate limiting", "Compare throttling with request volume in Monitoring."],
  quota: ["AI budget", "Check remaining capacity in AI & GPU before the UTC reset."],
  backup: ["Cloud backup", "Check the Windows backup task and last verified snapshot."],
  drive: ["Drive backup", "Check the Google trigger and latest snapshot verification."]
};

const filters={host:"GPU",failover:"GPU",busy:"GPU",security:"Access",errors:"Issues",
  limits:"Issues",slow:"AI",quota:"AI",backup:"Backup",drive:"Drive"};
function monitorLink(changes) {
  if (!changes.length) return "/beta/admin?tab=monitoring#logs";
  const kinds=new Set(changes.map(x=>filters[x.kind]));
  const at=Math.max(...changes.map(x=>x.time));
  return "/beta/admin?tab=monitoring&hours=48&filter="+(kinds.size===1?[...kinds][0]:"All")+"&at="+at+"#logs";
}

function teamsCard(env,incident) {
  const {changes=[],t=now(),observed={}}=incident||{};
  const items=changes.length ? changes.slice().sort((a,b)=>b.active-a.active||b.time-a.time) :
    [{kind:"test",time:t,active:false}];
  const line=(text,style={})=>({type:"TextBlock",wrap:true,text,...style});
  const card={type:"AdaptiveCard",version:"1.2",body:[
    line("MOMENTUM CLOUD   /   OPERATIONS",{size:"Small",weight:"Bolder",isSubtle:true})
  ]};
  for(const {kind,active,time} of items) {
    const test=kind==="test";
    const [title,action]=test ? ["Notification check","Confirm this card arrived in the intended chat."] : guidance[kind];
    const urgent=highPriority(kind);
    const status=test?"Test":!active?"Resolved":urgent?"High":"Warning";
    const color=test?"Accent":!active?"Good":urgent?"Attention":"Warning";
    const facts=[
      {title:"Detected",value:stamp(time)+" Dhaka"},
      {title:"Rule",value:test?"Manual admin test":rules[kind]},
      {title:"Latest check",value:test?"No service incident":observed[kind] || (active?"Triggered":"Cleared")}
    ];
    card.body.push({type:"Container",separator:true,spacing:"Medium",items:[
      line(status+" · "+title,{weight:"Bolder",size:"Medium",color}),
      {type:"FactSet",facts},
      line("Next step",{size:"Small",weight:"Bolder",isSubtle:true}),
      line(test||active?action:"No action needed. Review the log if this recurs.",{spacing:"Small"})
    ]});
  }
  card.body.push(line("Checked "+stamp(t)+" Dhaka · Production",{size:"Small",isSubtle:true,separator:true}));
  card.actions=[{type:"Action.OpenUrl",title:"Open monitoring",url:env.ORIGIN+monitorLink(changes)},
    {type:"Action.OpenUrl",title:"Alert history",url:env.ORIGIN+"/beta/admin?tab=alerts"}];
  return {type:"message",attachments:[{contentType:"application/vnd.microsoft.card.adaptive",contentUrl:null,content:card}]};
}

export async function deliver(env,channel,message,send=fetch,incident) {
  const email = channel==="email";
  const url = new URL(email ? "https://api.resend.com/emails" : env.TEAMS_WEBHOOK);
  if (!email && (url.protocol!=="https:" || url.username || url.password || url.port ||
      !/\.(?:logic\.azure\.com|environment\.api\.powerplatform\.com)$/.test(url.hostname)))
    throw Error("Invalid Teams endpoint");
  const body=email ? {from:"Momentum <onboarding@resend.dev>",to:[env.ALERT_EMAIL],
    subject:"Momentum Cloud alert",text:message} : teamsCard(env,incident);
  const response=await send(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
    headers:{"Content-Type":"application/json",...(email?{Authorization:"Bearer "+env.RESEND_API_KEY}:{})},
    body:JSON.stringify(body)});
  if (!response.ok) throw Error("Delivery failed");
}

// A quiet period can end a spike, but cannot prove a failed service recovered.
// Keep only service names between checks, so evidence survives log rotation.
async function requireRecovery(db, health, checks, end, writes) {
  const active = kind => health.some(x=>x.name==="rule/"+kind && x.status==="on");
  if (!["errors","slow","failover"].some(k=>active(k)||checks[k].state==="Firing")) return;
  const rows=await all(db,`SELECT service,
    max(CASE WHEN outcome='Failed' THEN id END) failed,
    max(CASE WHEN outcome IN ('OK','Host reply','Slow') THEN id END) success,
    max(CASE WHEN ms>? THEN id END) slow,
    max(CASE WHEN outcome IN ('OK','Host reply') AND ms<=? THEN id END) fast
    FROM service_log WHERE time>=? AND time<? GROUP BY service`,slowMs,slowMs,end-1800,end);
  for (const [kind,services] of Object.entries({errors:["AI","Sync","Sign-in"],slow:["AI"],failover:["GPU"]})) {
    const check=checks[kind];
    if (!active(kind) && check.state!=="Firing") continue;
    const key="waiting/"+kind;
    const previous=health.find(x=>x.name===key)?.status;
    const waiting=new Set(active(kind) && previous ? previous.split(",") : []);
    for (const service of services) {
      const row=rows.find(x=>x.service===service);
      if (!row) continue;
      const failure=kind==="slow"?row.slow:row.failed;
      const success=kind==="slow"?row.fast:row.success;
      if (failure && (!success || failure>=success)) waiting.add(service);
      else if (success) waiting.delete(service);
    }
    if (check.state!=="Firing" && waiting.size) {
      check.state="Firing";
      check.value="Awaiting success · "+[...waiting].join(", ");
    }
    const value=[...waiting].join(",");
    if (previous!==value) writes.push(setHealth(db,key,end,value));
  }
}

export async function sample(env,t=now(),send=fetch) {
  const db=env.DB, end=bucket(t);
  const recent=await first(db,`SELECT sum(CASE WHEN service='Access' THEN requests ELSE 0 END) denied,sum(errors) errors,sum(limited) limited,
    sum(CASE WHEN service='AI' THEN slow ELSE 0 END) slow,sum(local_ms) busy,
    sum(CASE WHEN service='AI' THEN requests ELSE 0 END) ai,
    sum(CASE WHEN service!='Access' THEN requests ELSE 0 END) traffic
    FROM service_metrics WHERE bucket>=? AND bucket<?`,end-1800,end);
  const day=Math.floor(t/86400);
  const usage=await first(db,`SELECT coalesce(sum(used),0)+coalesce(
    (SELECT used FROM retired_usage WHERE day=?),0) used FROM budgets WHERE day=?`,day,day);
  const health=await all(db,"SELECT * FROM service_health WHERE checked<=?",t);
  let hostMode="unpaired";
  if(env.GPU && env.RELAY_TOKEN) {
    try {
      const response=await relay(env,"status");
      if(!response.ok) throw Error("Status unavailable");
      const state=await response.json();
      if(typeof state.enabled!=="boolean" || typeof state.connected!=="boolean") throw Error("Incomplete status");
      hostMode=!state.enabled?"off":state.connected?"connected":"offline";
    } catch { hostMode="unreachable"; }
  }
  const gpu=await first(db,`SELECT count(*) requests,sum(CASE WHEN outcome='Failed' THEN 1 ELSE 0 END) failed
    FROM service_log WHERE time>=? AND time<? AND service='GPU' AND outcome IN ('OK','Failed')`,end-1800,end);
  const checks=evaluateRules({t,health,recent,gpu,hostMode,used:usage.used,paired:!!env.PICKUP_HASH});
  const writes=[];
  await requireRecovery(db,health,checks,end,writes);
  const observed=Object.fromEntries(Object.entries(checks).map(([key,item])=>[key,item.value]));
  const disconnected=hostMode==="offline"||hostMode==="unreachable";
  if(disconnected!==health.some(x=>x.name==="host-check" && x.status==="offline")) {
    writes.push(setHealth(db,"host-check",t,disconnected?"offline":"ok"),
      event(db,"GPU",disconnected?"Unavailable":"Recovered",0,t));
  }
  const enabled=channels(env);
  for (const [kind,check] of Object.entries(checks)) {
    const on=check.state==="Firing";
    const label="rule/"+kind;
    if ((health.find(x=>x.name===label)?.status==="on")===on) continue;
    writes.push(
      ...(["drive","backup"].includes(kind)?[event(db,filters[kind],on?"Failed":"Recovered",0,t)]:[]),
      db.prepare("INSERT OR IGNORE INTO service_events(time,kind,active,email,teams) VALUES(?,?,?,?,?)")
        .bind(end,kind,+on,enabled.email?"pending":"off",enabled.teams?"pending":"off"),
      db.prepare("INSERT OR REPLACE INTO service_health VALUES(?,?,?)").bind(label,t,on?"on":"off")
    );
  }
  // Commit the readings, heartbeat and rule transitions together.
  await db.batch([...writes,setHealth(db,"rule-snapshot",t,JSON.stringify(checks)),setHealth(db,"scheduler",t,"ok")]);
  await db.batch([
    db.prepare("DELETE FROM service_log WHERE time<?").bind(t-172800),
    db.prepare("DELETE FROM service_metrics WHERE bucket<?").bind(t-604800),
    db.prepare("DELETE FROM service_events WHERE time<?").bind(t-2592000),
  ]);
  // Batch simultaneous alerts. Claim delivery atomically, retry on the following two ticks.
  for (const channel of ["email","teams"]) {
    if (!enabled[channel]) continue;
    const changes=await all(db,`UPDATE service_events SET ${channel}='sending'
      WHERE ${channel} IN ('pending','retry') AND time>=?
      AND id IN (SELECT max(id) FROM service_events GROUP BY kind) RETURNING id,kind,active,time`,end-1800);
    if (!changes.length) continue;
    const message=changes.map(x=>(x.active?"Alert":"Resolved")+" · "+rules[x.kind]).join("\n")+
      "\n"+stamp(t)+" Dhaka\n"+env.ORIGIN+"/beta/admin";
    let ok=false;
    try { await deliver(env,channel,message,send,{changes,t,observed}); ok=true; } catch {}
    await db.batch(changes.map(x=>db.prepare(`UPDATE service_events SET ${channel}=? WHERE id=?`)
      .bind(ok?"sent":end-x.time>=1800?"failed":"retry",x.id)));
  }
}

export async function dashboard(env,t=now(),tab="monitoring",params=new URLSearchParams()) {
  const hours=params.get("hours")==="48"?48:24;
  const since=bucket(t)-(hours*4-1)*900;
  const db=env.DB;
  const stats=tab==="monitoring" ? await all(db,`SELECT service,sum(requests) n,sum(errors) errors,sum(limited) limited,
      sum(duration) duration,sum(local_ms) local_ms FROM service_metrics WHERE bucket>=?
      GROUP BY service`,since) : [];
  const offset=/^\d{1,6}$/.test(params.get("page"))?Number(params.get("page")):0;
  const history=tab==="alerts" ? await all(db,`SELECT time,kind,active,email,teams FROM service_events
    WHERE time>=? ORDER BY time DESC,id DESC LIMIT 13 OFFSET ?`,t-2592000,offset*12) : [];
  const health=await all(db,"SELECT * FROM service_health WHERE checked<=?",t);
  const find=name=>health.find(row=>row.name===name);
  const issues=Object.keys(rules).filter(k=>find("rule/"+k)?.status==="on");
  const monitor=find("scheduler");
  const status=!monitor?"Waiting for first check":t-monitor.checked>2100?"Checks overdue":
    issues.length?issues.length+" active":"No active alerts";
  const channelText=v=>["sent","failed","retry","pending","sending","off"].includes(v)?v:"unknown";
  const enabled=channels(env);
  const checkLine=monitor?"Last check · "+stamp(monitor.checked)+" Dhaka":"Checks every 15 minutes";
  const summary=`<div class="row"><h2>Service health</h2>
    <span role="status" class="pill ${monitor?(issues.length||t-monitor.checked>2100?"warn":"ok"):""}">${status}</span></div>
    <small>${checkLine}</small>`;
  if (tab==="alerts") {
    return `${rulePanel({find,t,stamp,guidance,filters})}
    <article><h2>Notifications</h2>
      <div class="entry row"><b>Email</b><span class="pill">${enabled.email?"Configured":env.PICKUP_HASH?"Google Apps Script":"Not connected"}</span></div>
      <div class="entry row"><b>Microsoft Teams</b><span class="pill">${enabled.teams?"Configured":"Not connected"}</span></div>
      ${Object.values(enabled).some(Boolean)?'<form method="post" action="/beta/admin"><button name="op" value="alertTest">Test direct notifications</button></form>':""}
      <details><summary>Connection help</summary>
        <p>Use the private Google script for email. Check delivery in Apps Script executions.</p>
        <p>For Teams, run connect-monitor.ps1 with the Teams option on your PC. Keep webhook URLs private.</p>
      </details>
    </article>
    <article id="incidents"><div class="row"><h2>Alert history</h2><small>30 days</small></div>
      ${history.slice(0,12).map(row=>`<div class="entry"><div class="row"><span class="pill ${row.active?"warn":"ok"}">${row.active?"Triggered":"Resolved"}</span>
      <small>${stamp(row.time)} Dhaka</small></div>
      <p>${Object.hasOwn(rules,row.kind)?rules[row.kind]:"Service change"}</p>
      ${Object.hasOwn(filters,row.kind)&&row.time>=t-172800?'<a href="'+monitorLink([row]).replaceAll("&","&amp;")+'">View incident log</a>':""}
      <small>Direct email ${channelText(row.email)} · Teams ${channelText(row.teams)}</small></div>`).join("")||"<p>No alerts recorded.</p>"}
      ${offset||history.length>12?`<div class="pager">
        ${offset?`<a href="/beta/admin?tab=alerts&amp;page=${offset-1}#incidents">Newer</a>`:""}
        <small>Page ${offset+1}</small>
        ${history.length>12?`<a href="/beta/admin?tab=alerts&amp;page=${offset+1}#incidents">Older</a>`:""}</div>`:""}
    </article>`;
  }
  const checked=key=>{
    const r=find(key);
    if (!r) return key==="drive"?"Not connected":"No check yet";
    return (r.status!=="ok"?"Failed":t-r.checked>129600?"Overdue":"Verified")+" · "+stamp(r.checked);
  };
  const {picker,chart,log}=await serviceHistory(db,params,t,hours,since);
  return `<article class="monitor">${summary}
    ${picker}
    ${issues.length?'<div><a href="/beta/admin?tab=alerts">Review active alerts →</a></div>':""}
    <div class="entry row"><b>Service requests</b><small>Last ${hours} hours</small></div>
    <div class="metrics">${["AI","Sync","Sign-in"].map(service=>{
      const x=stats.find(row=>row.service===service);
      return `<div>${service}<strong>${x?.n||0}</strong><small>${x?Math.round(x.duration/x.n)+" ms avg":"No traffic"}</small>
        ${x?.errors?'<br><span class="warn">'+x.errors+' failed</span>':""}${x?.limited?"<br>"+x.limited+" limited":""}</div>`;
    }).join("")}</div>
    <small>${stats.find(x=>x.service==="Access")?.n||0} sampled access denials</small>${chart}</article>
    <div class="grid"><article><h2>Backups</h2>
      <div class="entry row"><b>Cloud snapshot</b><small>${checked("backup")}</small></div>
      <div class="entry row"><b>Google Drive</b><small>${checked("drive")}</small></div>
    </article>
    <article><h2>AI activity</h2>
      <p>${Math.round((stats.find(x=>x.service==="AI")?.local_ms||0)/1000)} seconds waiting on the host PC in the last ${hours} hours.</p>
      <a href="/beta/admin?tab=ai">View usage and GPU →</a>
    </article></div>${log}`;
}

async function serviceHistory(db,params,t,hours,since) {
  const types=["All","Issues","AI","GPU","Sync","Sign-in","Access","Backup","Drive"];
  const filter=types.includes(params.get("filter"))?params.get("filter"):"All";
  const before=Number(params.get("before"));
  const at=Number(params.get("at"));
  const focus=Number.isSafeInteger(at)&&at>0&&at>=t-172800&&at<=t;
  const base="/beta/admin?tab=monitoring&amp;hours="+hours+(focus?"&amp;at="+at:"");
  const picker=`<div class="period"><span>Time range</span>
    ${[24,48].map(n=>`<a href="/beta/admin?tab=monitoring&amp;hours=${n}&amp;filter=${filter}" ${hours===n?'aria-current="true"':""}>${n}h</a>`).join("")}
    <a class="refresh" href="${base}&amp;filter=${filter}">Refresh</a></div>`;
  const span=hours*150;
  const bars=await all(db,`SELECT CAST((bucket-?)/? AS INTEGER) AS bin,sum(requests) n,
    sum(errors+limited) errors FROM service_metrics WHERE bucket>=? AND bucket<=?
    AND service!='Access' GROUP BY bin ORDER BY bin`,since,span,since,t);
  const peak=Math.max(1,...bars.map(row=>row.n));
  const chart=`<div class="entry row"><b>Request volume</b><small>${hours===24?"Hourly":"Every 2 hours"} · Peak ${bars.length?peak:0}</small></div>
    <div class="bars" role="img" aria-label="Requests over the last ${hours} hours, peak ${bars.length?peak:0}">${Array.from({length:24},(_,i)=>{
      const x=bars.find(row=>row.bin===i);
      return `<i title="${stamp(since+span*i)} · ${x?.n||0} requests" class="${x?.errors?"bad":""}" style="height:${x?Math.max(6,Math.round(100*x.n/peak)):2}%"></i>`;
    }).join("")}</div>
    <div class="row"><small>${stamp(since)}</small><small>${stamp(t)} Dhaka</small></div>
    <small>Coral marks failures or throttling. Flat marks mean no recorded traffic.</small>`;
  const start=focus?Math.max(t-172800,at-3600):t-hours*3600;
  const end=focus?Math.min(t,at+900):t;
  const args=[start,end];
  let where="time>=? AND time<=?";
  if (filter==="Issues") where+=" AND outcome IN ('Failed','Limited','Denied','Slow','Unavailable')";
  else if (filter!=="All") { where+=" AND service=?"; args.push(filter); }
  if(Number.isSafeInteger(before)&&before>0) {where+=" AND id<?";args.push(before);}
  const entries=await all(db,"SELECT id,time,service,outcome,ms,diagnostic FROM service_log WHERE "+where+" ORDER BY id DESC LIMIT 31",...args);
  const log=`<article id="logs"><div class="row"><h2>Service log</h2><small>${focus?stamp(start)+" to "+stamp(end):"Last "+hours+"h"} · Dhaka</small></div>
    ${focus?'<div class="row"><b>Incident window</b><a href="/beta/admin?tab=monitoring&amp;hours=48#logs">Show full log</a></div>':params.has("at")?"<p>Incident window unavailable. Showing recent events.</p>":""}
    <div class="period" aria-label="Log filters">${types.map(name=>`<a href="${base}&amp;filter=${name}#logs" ${filter===name?'aria-current="true"':""}>${name}</a>`).join("")}</div>
    ${entries.slice(0,30).map(row=>{
      const outcome=["OK","Incomplete","Cancelled","Failed","Limited","Denied","Slow","Host reply","Admin only","Off","All members","Unavailable","Recovered"].includes(row.outcome)?row.outcome:"Other";
      const [status,code]=String(row.diagnostic||"").split("/");
      const detail=Object.hasOwn(hints,code)?code+" · "+hints[code]:"";
      const http=/^[1-5][0-9]{2}$/.test(status)?"HTTP "+status:"";
      const issue=["Failed","Limited","Denied","Slow","Unavailable"].includes(outcome);
      const seconds=String(row.time%60).padStart(2,"0");
      return `<div class="entry"><div class="row"><span><b>${types.includes(row.service)?row.service:"Service"}</b> · <span class="${issue?"warn":""}">${outcome}</span>${row.ms?" · "+Number(row.ms)+" ms":""}</span><small>${stamp(row.time)}:${seconds}</small></div>
        <small>${["Event #"+Number(row.id),http,detail].filter(Boolean).join(" · ")}</small></div>`;
    }).join("")||"<p>No matching events in this period.</p>"}
    <div class="pager">${before?`<a href="${base}&amp;filter=${filter}#logs">Latest</a>`:""}
    ${entries.length>30?`<a href="${base}&amp;filter=${filter}&amp;before=${Number(entries[29].id)}#logs">Older events →</a>`:""}</div>
    <small>Event details expire after 48 hours. No message content or account identifiers.</small></article>`;
  return {picker,chart,log};
}
