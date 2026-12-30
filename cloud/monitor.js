// Operational counters only. Never pass URLs, request bodies, IDs or exceptions to storage.
const services = {"/denied":"Access","/beta/ask":"AI", "/beta/store":"Sync", "/beta/callback":"Sign-in"};
export const rules = {
  security: "Repeated rejected access attempts in 30 minutes",
  errors: "3 or more service failures in 30 minutes",
  slow: "3 or more AI replies over 15 seconds in 30 minutes",
  busy: "10 minutes of host AI request time in 30 minutes",
  limits: "5 or more throttled requests in 30 minutes",
  quota: "80% of the daily AI budget used",
  backup: "Cloud snapshot failed or unverified for 36 hours",
  drive: "Drive copy failed or unverified for 36 hours",
};
const now = () => Math.floor(Date.now()/1000);
const bucket = t => Math.floor(t/900)*900;
const stamp = t => new Date(t*1000).toLocaleString("en-GB", {
  timeZone:"Asia/Dhaka", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit"
});
const first = (db, sql, ...args) => db.prepare(sql).bind(...args).first();
const all = async (db, sql, ...args) => (await db.prepare(sql).bind(...args).all()).results;
const setHealth = (db,key,time,status) => db.prepare(
  "INSERT INTO service_health VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET checked=excluded.checked,status=excluded.status"
).bind(key,time,status).run();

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

export async function record(db,path,response,ms,t=now()) {
  if (!Object.hasOwn(services,path)) return;
  const status=response.status;
  if (path!=="/denied" && status>=400 && status<500 && status!==429) return;
  const failed = status>=500 || (path==="/beta/callback" && response.headers.get("Location")?.startsWith("/beta?retry="));
  const local = response.headers.get("X-Momentum-Provider")==="local";
  await db.prepare(`INSERT INTO service_metrics VALUES(?,?,1,?,?,?,?,?)
    ON CONFLICT(bucket,service) DO UPDATE SET requests=requests+1, errors=errors+excluded.errors,
    limited=limited+excluded.limited, duration=duration+excluded.duration, slow=slow+excluded.slow,
    local_ms=local_ms+excluded.local_ms`).bind(bucket(t),services[path],failed?1:0,status===429?1:0,
    ms,ms>15000?1:0,local?ms:0).run();
}

const channels = env => ({
  email: Boolean(env.RESEND_API_KEY && env.ALERT_EMAIL),
  teams: Boolean(env.TEAMS_WEBHOOK)
});

export async function deliver(env,channel,message,send=fetch) {
  const email = channel==="email";
  const url = new URL(email ? "https://api.resend.com/emails" : env.TEAMS_WEBHOOK);
  if (!email && (url.protocol!=="https:" || url.username || url.password || url.port ||
      !/\.(?:logic\.azure\.com|environment\.api\.powerplatform\.com)$/.test(url.hostname)))
    throw Error("Invalid Teams endpoint");
  const body=email ? {from:"Momentum <onboarding@resend.dev>",to:[env.ALERT_EMAIL],
    subject:"Momentum Cloud alert",text:message} : {
    type:"message", attachments:[{contentType:"application/vnd.microsoft.card.adaptive",
      content:{type:"AdaptiveCard",version:"1.2",body:[{type:"TextBlock",wrap:true,text:message}]}}]};
  const response=await send(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
    headers:{"Content-Type":"application/json",...(email?{Authorization:"Bearer "+env.RESEND_API_KEY}:{})},
    body:JSON.stringify(body)});
  if (!response.ok) throw Error("Delivery failed");
}

export async function sample(env,t=now(),send=fetch) {
  const db=env.DB, end=bucket(t);
  const recent=await first(db,`SELECT sum(CASE WHEN service='Access' THEN requests ELSE 0 END) denied,sum(errors) errors,sum(limited) limited,
    sum(CASE WHEN service='AI' THEN slow ELSE 0 END) slow,sum(local_ms) busy
    FROM service_metrics WHERE bucket>=? AND bucket<?`,end-1800,end);
  const day=Math.floor(t/86400);
  const usage=await first(db,`SELECT coalesce(sum(used),0)+coalesce(
    (SELECT used FROM retired_usage WHERE day=?),0) used FROM budgets WHERE day=?`,day,day);
  const health=await all(db,"SELECT * FROM service_health WHERE checked<=?",t);
  const stale=name=>{
    const entry=health.find(x=>x.name===name);
    return entry ? entry.status!=="ok" || t-entry.checked>129600 : name==="backup" || (name==="drive" && !!env.PICKUP_HASH);
  };
  const flags={security:recent.denied>=5,errors:recent.errors>=3,slow:recent.slow>=3,busy:recent.busy>=600000,
    limits:recent.limited>=5,quota:usage.used>=200,backup:stale("backup"),drive:stale("drive")};
  const enabled=channels(env);
  for (const [kind,on] of Object.entries(flags)) {
    const label="rule/"+kind;
    if ((health.find(x=>x.name===label)?.status==="on")===on) continue;
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO service_events(time,kind,active,email,teams) VALUES(?,?,?,?,?)")
        .bind(end,kind,+on,enabled.email?"pending":"off",enabled.teams?"pending":"off"),
      db.prepare("INSERT OR REPLACE INTO service_health VALUES(?,?,?)").bind(label,t,on?"on":"off")
    ]);
  }
  await setHealth(db,"scheduler",t,"ok");
  await db.batch([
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
    try { await deliver(env,channel,message,send); ok=true; } catch {}
    await db.batch(changes.map(x=>db.prepare(`UPDATE service_events SET ${channel}=? WHERE id=?`)
      .bind(ok?"sent":end-x.time>=1800?"failed":"retry",x.id)));
  }
}

export async function dashboard(env,t=now(),tab="monitoring") {
  const db=env.DB;
  const stats=tab==="monitoring" ? await all(db,`SELECT service,sum(requests) n,sum(errors) errors,sum(limited) limited,
      sum(duration) duration,sum(local_ms) local_ms FROM service_metrics WHERE bucket>=?
      GROUP BY service`,bucket(t)-85500) : [];
  const history=tab==="alerts" ? await all(db,`SELECT time,kind,active,email,teams FROM service_events
    WHERE time>=? ORDER BY time DESC,id DESC LIMIT 12`,t-2592000) : [];
  const health=await all(db,"SELECT * FROM service_health WHERE checked<=?",t);
  const find=name=>health.find(row=>row.name===name);
  const issues=Object.keys(rules).filter(k=>find("rule/"+k)?.status==="on");
  const monitor=find("scheduler");
  const status=!monitor?"Waiting for first check":t-monitor.checked>2100?"Checks overdue":
    issues.length?issues.length+" active":"No active alerts";
  const channelText=v=>["sent","failed","retry","pending","sending","off"].includes(v)?v:"unknown";
  const enabled=channels(env);
  const checkLine=monitor?"Last check · "+stamp(monitor.checked)+" Dhaka":"Checks every 15 minutes";
  const summary=`<div class="row"><h2>${tab==="alerts"?"Active alerts":"Service health"}</h2>
    <span role="status" class="pill ${monitor?(issues.length||t-monitor.checked>2100?"warn":"ok"):""}">${status}</span></div>
    <small>${checkLine}</small>`;
  if (tab==="alerts") {
    return `<article>${summary}
      ${issues.map(k=>'<p class="warn">'+rules[k]+'</p>').join("")}
      <details><summary>Alert rules</summary><ul>${Object.values(rules).map(r=>"<li>"+r+"</li>").join("")}</ul></details>
    </article>
    <article><h2>Notifications</h2>
      <div class="entry row"><b>Email</b><span class="pill">${enabled.email?"Configured":env.PICKUP_HASH?"Google Apps Script":"Not connected"}</span></div>
      <div class="entry row"><b>Microsoft Teams</b><span class="pill">${enabled.teams?"Configured":"Not connected"}</span></div>
      ${Object.values(enabled).some(Boolean)?'<form method="post" action="/beta/admin"><button name="op" value="alertTest">Test direct notifications</button></form>':""}
      <details><summary>Connection help</summary>
        <p>Use the private Google script for email. Check delivery in Apps Script executions.</p>
        <p>For Teams, run connect-monitor.ps1 with the Teams option on your PC. Keep webhook URLs private.</p>
      </details>
    </article>
    <article><div class="row"><h2>Alert history</h2><small>Latest 12 · 30 days</small></div>
      ${history.map(row=>`<div class="entry"><div class="row"><span class="pill ${row.active?"warn":"ok"}">${row.active?"Triggered":"Resolved"}</span>
      <small>${stamp(row.time)} Dhaka</small></div>
      <p>${Object.hasOwn(rules,row.kind)?rules[row.kind]:"Service change"}</p>
      <small>Direct email ${channelText(row.email)} · Teams ${channelText(row.teams)}</small></div>`).join("")||"<p>No alerts recorded.</p>"}
    </article>`;
  }
  const checked=key=>{
    const r=find(key);
    if (!r) return key==="drive"?"Not connected":"No check yet";
    return (r.status!=="ok"?"Failed":t-r.checked>129600?"Overdue":"Verified")+" · "+stamp(r.checked);
  };
  return `<article class="monitor">${summary}
    ${issues.length?'<div><a href="/beta/admin?tab=alerts">Review active alerts →</a></div>':""}
    <div class="entry row"><b>Service requests</b><small>Last 24 hours</small></div>
    <div class="metrics">${["AI","Sync","Sign-in"].map(service=>{
      const x=stats.find(row=>row.service===service);
      return `<div>${service}<strong>${x?.n||0}</strong><small>${x?Math.round(x.duration/x.n)+" ms avg":"No traffic"}</small>
        ${x?.errors?'<br><span class="warn">'+x.errors+' failed</span>':""}${x?.limited?"<br>"+x.limited+" limited":""}</div>`;
    }).join("")}</div>
    <small>${stats.find(x=>x.service==="Access")?.n||0} sampled access denials</small></article>
    <div class="grid"><article><h2>Backups</h2>
      <div class="entry row"><b>Cloud snapshot</b><small>${checked("backup")}</small></div>
      <div class="entry row"><b>Google Drive</b><small>${checked("drive")}</small></div>
    </article>
    <article><h2>AI activity</h2>
      <p>${Math.round((stats.find(x=>x.service==="AI")?.local_ms||0)/1000)} seconds waiting on the host PC in the last 24 hours.</p>
      <a href="/beta/admin?tab=ai">View usage and GPU →</a>
    </article></div>`;
}
