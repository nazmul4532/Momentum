// Standalone, private Google Apps Script. Never deploy as a web app.
const SOURCE = "https://momentum.nazlab.workers.dev/ops/pickup";
const config = () => PropertiesService.getScriptProperties();
const hashBytes = bytes => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,bytes);
const hex = bytes => bytes.map(b => ("0"+(b&255).toString(16)).slice(-2)).join("");

function pair() {
  const props=config();
  if (!props.getProperty("token"))
    props.setProperty("token", (Utilities.getUuid()+Utilities.getUuid()).replace(/-/g,""));
  // Only the public fingerprint goes to the operator.
  console.log(Utilities.base64EncodeWebSafe(hashBytes(Utilities.newBlob(props.getProperty("token")).getBytes())).replace(/=+$/,""));
}

function install() {
  if (!config().getProperty("token")) throw Error("Run pair first.");
  if (!Session.getEffectiveUser().getEmail()) throw Error("Missing email");
  const state = JSON.parse(read_().getContentText());
  if (!state.version) throw Error("Wait for a staged backup.");
  copy_(state.version);
  sendNotice_([{kind:"setup",time:Math.floor(Date.now()/1000)}]);
  if (!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==="check"))
    ScriptApp.newTrigger("check").timeBased().everyMinutes(15).create();
}

function read_(extra={},method="get") {
  const headers={Authorization:"Bearer "+config().getProperty("token"),...extra};
  const response=UrlFetchApp.fetch(SOURCE,{method,headers,followRedirects:false,muteHttpExceptions:true});
  if (![200,204].includes(response.getResponseCode())) throw Error("Pickup unavailable");
  return response;
}

function copy_(version) {
  if (!/^[a-f0-9]{64}$/.test(version)) throw Error("Missing archive");
  const props=config();
  let folder=props.getProperty("folder");
  if (!folder) {
    folder=Drive.Files.create({name:"Momentum Cloud backups",mimeType:"application/vnd.google-apps.folder"}).id;
    props.setProperty("folder",folder);
  }
  const meta=Drive.Files.get(folder,{fields:"shared,trashed"});
  if (meta.shared || meta.trashed) throw Error("Folder is shared or unavailable");
  const files=Drive.Files.list({
    q:"'"+folder+"' in parents and trashed=false and appProperties has { key='momentum' and value='v1' }",
    fields:"files(id,name,shared,createdTime)",orderBy:"createdTime desc",pageSize:100
  }).files || [];
  const name="cloud-"+version+".mmc";
  let file=files.find(f=>f.name===name);
  if (!file) {
    const blob=read_({Accept:"application/octet-stream"}).getBlob();
    if (hex(hashBytes(blob.getBytes()))!==version) throw Error("Checksum failed");
    file=Drive.Files.create({name,parents:[folder],appProperties:{momentum:"v1"}},blob,{fields:"id,shared"});
  }
  if (file.shared || !/^[a-zA-Z0-9_-]+$/.test(file.id)) throw Error("Unsafe destination");
  // Google access tokens are sent only to Google's own API.
  const stored=UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/"+file.id+"?alt=media",
    {headers:{Authorization:"Bearer "+ScriptApp.getOAuthToken()},followRedirects:false});
  if (hex(hashBytes(stored.getContent()))!==version) throw Error("Readback failed");
  for (const old of files.filter(f=>f.id!==file.id && /^cloud-[a-f0-9]{64}\.mmc$/.test(f.name)).slice(2))
    Drive.Files.update({trashed:true},old.id,null,{fields:"id"});
  read_({"X-Verified-Archive":version},"post");
  props.setProperties({verified:version,when:String(Date.now())});
}

function sendNotice_(changes,observed={},remaining=[]) {
  const mail=alertMail_(alertNotice_(ALERT_DEFS_,SOURCE.split("/ops/")[0],{changes,observed,remaining}));
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(),mail.subject,mail.text,
    {name:"Momentum",htmlBody:mail.html});
}

function testEmail() {
  sendNotice_([]);
}

function poll_() {
  const info=JSON.parse(read_({"X-Momentum-Client":"mail-v2"}).getContentText());
  if(!Array.isArray(info.active)||!Number.isFinite(info.latest)) throw Error("Missing health data");
  return info;
}

function verifyTemplate() {
  const info=poll_();
  const preview=alertMail_(alertNotice_(ALERT_DEFS_,SOURCE.split("/ops/")[0]));
  if(!info.times || !preview.html) throw Error("Template update pending");
  console.log("Template ready. No email sent.");
}

function check() {
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const props=config();
    const previous=JSON.parse(props.getProperty("alertKeys")||"[]");
    const current=new Set(previous);
    const now=Math.floor(Date.now()/1000);
    let observed={},times={};
    try {
      const info=poll_();
      if (!info.latest || now-info.latest>2100) {
        current.add("scheduler");
      } else {
        current.clear();
        for(const k of info.active) {
          if(Object.prototype.hasOwnProperty.call(ALERT_DEFS_,k) &&
            !["setup","test","scheduler","pickup"].includes(k)) current.add(k);
        }
        observed=info.observed||{};
        times=info.times||{};
      }
      if (info.version!==props.getProperty("verified") || Date.now()-Number(props.getProperty("when"))>=86400000)
        copy_(info.version);
      props.deleteProperty("failures");
      current.delete("pickup");
    } catch {
      const count=Number(props.getProperty("failures")||0)+1;
      props.setProperty("failures",String(count));
      if(count>=2 || previous.includes("pickup")) current.add("pickup");
    }
    // Remember only delivered transitions. Retry a failed send on the next poll.
    const changes=[],remaining=[];
    for(const kind of new Set([...previous,...current])) {
      const active=current.has(kind);
      if(active!==previous.includes(kind)) changes.push({kind,active,time:times[kind]||now});
      else if(active) remaining.push(kind);
    }
    if(changes.length) {
      sendNotice_(changes,observed,remaining);
      props.setProperty("alertKeys",JSON.stringify([...current]));
    }
    props.deleteProperty("active");
  } finally {lock.releaseLock();}
}

// Generated by ops/sync-alerts.mjs
const ALERT_DEFS_ = {
  "host": [
    "GPU connection",
    "Check the helper and PC connection in AI & GPU.",
    "GPU fallback enabled but host unavailable for two checks",
    "GPU",
    false
  ],
  "failover": [
    "GPU failures",
    "Check host availability and recent failed requests.",
    "3 or more failed host requests in 30 minutes",
    "GPU",
    false
  ],
  "security": [
    "Access rejections",
    "Review denied events in Monitoring for unusual bursts.",
    "5 or more sampled access denials in 30 minutes",
    "Access",
    true
  ],
  "errors": [
    "Service failures",
    "Filter the service log by Issues to locate the failing service.",
    "3 or more service failures in 30 minutes",
    "Issues",
    true
  ],
  "slow": [
    "Slow AI replies",
    "Review AI latency and host availability.",
    "3 or more AI requests over 15 seconds in 30 minutes",
    "AI",
    false
  ],
  "busy": [
    "Sustained GPU use",
    "Check host utilization and pause fallback if needed.",
    "10 minutes of host AI request time in 30 minutes",
    "GPU",
    false
  ],
  "limits": [
    "Rate limiting",
    "Compare throttling with request volume in Monitoring.",
    "5 or more throttled requests in 30 minutes",
    "Issues",
    false
  ],
  "quota": [
    "AI budget",
    "Check remaining capacity in AI & GPU before the UTC reset.",
    "200 of 250 daily AI requests (80% of the daily AI budget)",
    "AI",
    false
  ],
  "backup": [
    "Cloud backup",
    "Check the Windows backup task and last verified snapshot.",
    "Cloud snapshot failed or unverified for over 36 hours",
    "Backup",
    true
  ],
  "drive": [
    "Drive backup",
    "Check the Google trigger and latest snapshot verification.",
    "Drive copy failed or unverified for over 36 hours",
    "Drive",
    true
  ],
  "scheduler": [
    "Monitoring overdue",
    "Check the scheduled Worker and its latest run.",
    "No successful check for 35 minutes",
    "All",
    true
  ],
  "pickup": [
    "Site or Drive verification failed",
    "Check script executions and the latest verified archive before replacing any files.",
    "Two consecutive failed checks",
    "Drive",
    true
  ],
  "test": [
    "Notification check",
    "Confirm this message arrived in the intended inbox or chat.",
    "Manual admin test",
    "All",
    false
  ],
  "setup": [
    "Drive connected",
    "Keep the script private and your recovery keys separate.",
    "Setup complete. Drive copy verified.",
    "Drive",
    false
  ]
};

function alertNotice_(defs,origin,{changes=[],observed={},t=Math.floor(Date.now()/1000),remaining=[]}={}) {
  const stamp=time=>new Date(time*1000).toLocaleString("en-GB",{
    timeZone:"Asia/Dhaka",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"
  })+" Dhaka";
  const rows=(changes.length?changes:[{kind:"test",time:t}]).map(({kind,active,time})=>{
    const [title,action,rule,filter,urgent]=defs[kind];
    const status=kind==="test"?"Test":kind==="setup"?"Connected":!active?"Resolved":urgent?"High":"Warning";
    const reading=kind==="test"?"No service incident":kind==="setup"?"Readback verified":
      observed[kind] || (active?"Triggered":"Cleared");
    return {title,status,rule,filter,reading,at:stamp(time),
      action:status==="Resolved"?"No action needed. Review the log if this recurs.":action};
  });
  const order=["High","Warning","Resolved","Test","Connected"];
  rows.sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status));
  const first=rows[0];
  const filters=new Set(rows.map(r=>r.filter));
  const path=changes.length?("&hours=48&filter="+(filters.size===1?first.filter:"All")+
    "&at="+Math.max(...changes.map(c=>c.time))):"";
  const other=remaining.filter(k=>Object.prototype.hasOwnProperty.call(defs,k)).map(k=>defs[k][0]);
  const subject="[Momentum] "+first.status+" · "+first.title+(rows.length>1?" +"+(rows.length-1):"")+
    (other.length?" · "+other.length+" still open":"");
  return {subject,rows,at:stamp(t),other:other.length?"Still open: "+other.join(", "):"",
    links:[["Open monitoring",origin+"/beta/admin?tab=monitoring"+path+"#logs"],
      ["Alert history",origin+"/beta/admin?tab=alerts"]]};
}

function alertMail_(notice) {
  const esc=value=>String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const colors={High:"#b42335",Warning:"#904200",Resolved:"#08785c",Test:"#5344c0",Connected:"#08785c"};
  const {subject,rows,at,other,links}=notice;
  const text=[subject,...rows.map(r=>[r.status+" · "+r.title,r.at,"Latest check: "+r.reading,
    "Rule: "+r.rule,"Next step: "+r.action].join("\n")),other,...links.map(([label,url])=>label+": "+url),
    "Checked "+at].filter(Boolean).join("\n\n");
  const cards=rows.map(r=>`<div style="border:1px solid #dedfeb;border-left:5px solid ${colors[r.status]};border-radius:10px;padding:16px;margin:0 0 14px">
    <div style="color:${colors[r.status]};font-size:13px;font-weight:700">${r.status.toUpperCase()} &nbsp;·&nbsp; ${esc(r.at)}</div>
    <h2 style="font-size:21px;line-height:1.3;color:#1e213c;margin:6px 0 14px">${esc(r.title)}</h2>
    <b>Latest check</b><div style="margin:2px 0 12px">${esc(r.reading)}</div>
    <b>Rule</b><div style="margin:2px 0 12px">${esc(r.rule)}</div>
    <div style="padding:12px;background:#f3f2ff;border-radius:8px"><b>Next step</b><br>${esc(r.action)}</div></div>`).join("");
  const html=`<div style="background:#f0f1fa;padding:16px 8px;font:15px/1.5 Arial,sans-serif;color:#373955">
    <div style="max-width:560px;margin:auto;background:#fff;border-radius:15px;overflow:hidden">
    <div style="background:#20213e;color:#fff;padding:20px;font-size:20px;font-weight:bold">Momentum <span style="color:#c0baff;font-size:14px"> &nbsp; / &nbsp; Operations</span></div>
    <div style="padding:18px">${cards}${other?"<p><b>"+esc(other)+"</b></p>":""}
    ${links.map(([label,url],i)=>`<a style="display:inline-block;padding:12px 14px;border-radius:9px;font-weight:bold;text-decoration:none;background:${i?"#fff":"#5946c9"};color:${i?"#5141a8":"#fff"}" href="${esc(url)}">${label}</a>`).join("")}
    <div style="margin-top:14px;font-size:12px;color:#60637b">Production · Checked ${esc(at)}</div></div></div></div>`;
  return {subject,text,html};
}
