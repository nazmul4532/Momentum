import {escapeText} from "./pages.js";

const slowSeconds=15;
export const slowMs=slowSeconds*1000;
const maxAge=36*3600;
const daily=250;
const threshold={failover:3,security:5,errors:3,slow:3,busy:600000,limits:5,quota:daily*0.8};
const descriptions={
  host:"GPU fallback enabled but host unavailable for two checks",
  failover:`${threshold.failover} or more failed host requests in 30 minutes`,
  security:`${threshold.security} or more sampled access denials in 30 minutes`,
  errors:`${threshold.errors} or more service failures in 30 minutes`,
  slow:`${threshold.slow} or more AI requests over ${slowSeconds} seconds in 30 minutes`,
  busy:`${threshold.busy/60000} minutes of host AI request time in 30 minutes`,
  limits:`${threshold.limits} or more throttled requests in 30 minutes`,
  quota:`${threshold.quota} of ${daily} daily AI requests (80% of the daily AI budget)`,
  backup:`Cloud snapshot failed or unverified for over ${maxAge/3600} hours`,
  drive:`Drive copy failed or unverified for over ${maxAge/3600} hours`,
};
const limits={
  host:"2 missed checks in a row",
  failover:`${threshold.failover}+ failures / 30 min`,
  security:`${threshold.security}+ sampled denials / 30 min`,
  errors:`${threshold.errors}+ failures / 30 min`,
  slow:`${threshold.slow}+ over ${slowSeconds}s / 30 min`,
  busy:`${threshold.busy/60000} min of host time / 30 min`,
  limits:`${threshold.limits}+ throttled / 30 min`,
  quota:`${threshold.quota} daily requests (80%)`,
  backup:`Failure or over ${maxAge/3600}h old`,
  drive:`Failure or over ${maxAge/3600}h old`
};
export {descriptions as rules};
export const highPriority=kind=>["backup","drive","errors","security"].includes(kind);

// Use the same evaluated results for notifications and the admin snapshot.
export function evaluateRules({t,health,recent,gpu,hostMode,used,paired}) {
  const checks={};
  function add(key,value,on,normal="Healthy") {
    checks[key]={value,state:on?"Firing":normal};
  }
  const offline=hostMode==="offline"||hostMode==="unreachable";
  const repeated=offline && health.some(x=>x.name==="host-check" && x.status==="offline");
  const hostLabel={off:"Fallback off",unpaired:"Not paired",connected:"Connected",
    offline:"Disconnected",unreachable:"Relay unavailable"}[hostMode];
  add("host",hostLabel+(offline?(repeated?" · 2+ checks":" · 1 check"):""),repeated,
    offline?"Pending":hostMode==="connected"?"Healthy":"Disabled");
  const measure=(key,n,unit,requests)=>{
    add(key,(n||0)+" "+unit+" in 30 min",n>=threshold[key],requests?"Healthy":"No traffic");
  };
  measure("errors",recent.errors,"failures",recent.traffic);
  measure("slow",recent.slow,"slow requests",recent.ai);
  measure("limits",recent.limited,"limited",recent.traffic);
  measure("security",recent.denied,"sampled denials",true);
  measure("failover",gpu.failed,"failures",gpu.requests);
  const seconds=Math.floor((recent.busy||0)/1000);
  add("busy",Math.floor(seconds/60)+"m "+seconds%60+"s in 30 min",recent.busy>=threshold.busy,
    gpu.requests?"Healthy":"No traffic");
  add("quota",used+" of "+daily+" used",used>=threshold.quota);
  for(const key of ["backup","drive"]) {
    const entry=health.find(x=>x.name===key);
    if(key==="drive"&&!paired) {add(key,"Not connected",false,"Disabled");continue;}
    const age=entry?t-entry.checked:0;
    const ageLabel=Math.floor(age/3600)+"h "+Math.floor(age/60)%60+"m ago";
    add(key,!entry?"Never verified":(entry.status==="ok"?"Verified ":"Failed ")+ageLabel,
      !entry||entry.status!=="ok"||age>maxAge);
  }
  return checks;
}

const order=["Firing","Pending","Overdue","Waiting","Healthy","No traffic","Disabled"];
export function rulePanel({find,t,stamp,guidance,filters}) {
  const scheduler=find("scheduler"), snapshot=find("rule-snapshot");
  const stale=scheduler && t-scheduler.checked>2100;
  let readings;
  if(snapshot && snapshot.checked===scheduler?.checked) {
    try { readings=JSON.parse(snapshot.status); } catch { /* Wait for a complete sample. */ }
  }
  const rows=Object.keys(descriptions).map(kind=>{
    const change=find("rule/"+kind);
    const sample=readings?.[kind];
    const known=sample && order.includes(sample.state) && typeof sample.value==="string";
    const firing=change?.status==="on";
    const state=stale?"Overdue":firing?"Firing":known?sample.state:"Waiting";
    return {kind,state,firing,change,value:known?sample.value:"Awaiting check"};
  }).sort((a,b)=>Number(b.firing)-Number(a.firing)||order.indexOf(a.state)-order.indexOf(b.state));
  const count=rows.filter(row=>row.firing).length;
  const status=stale?"Checks overdue":count?count+" firing":!readings?"Awaiting readings":"None firing";
  const checked=scheduler?stamp(scheduler.checked)+" Dhaka":"Awaiting first check";
  return `<article class="ruleBoard">
    <div class="row"><h2>Alert rules</h2><span role="status" class="pill ${stale||count?"warn":""}">${status}</span></div>
    <div class="row"><small>${checked}</small><a href="/beta/admin?tab=alerts">Refresh</a></div>
    <div class="ruleHead" aria-hidden="true"><span>Rule</span><span>Last reading</span><span>Threshold</span><span>Status</span></div>
    ${rows.map(({kind,state,firing,change,value})=>{
      const [title,action]=guidance[kind];
      const label=stale&&firing?"Last firing":state;
      const tone=firing?"warn":state==="Healthy"?"ok":state==="Pending"||stale?"attention":"";
      const last=change?(firing?"Firing since ":"Last cleared ")+stamp(change.checked)+" Dhaka":"";
      return `<details class="rule" data-rule="${kind}">
        <summary><b>${title}</b><span class="reading">${escapeText(value)}</span>
          <span class="threshold">${limits[kind]}</span><span class="pill ${tone}">${label}</span></summary>
        <div class="ruleBody"><small>${highPriority(kind)?"High priority":"Warning"}${last?" · "+last:""}</small>
          <p>${descriptions[kind]}. ${action}</p><a href="/beta/admin?tab=monitoring&amp;filter=${filters[kind]}#logs">View service log ›</a>
        </div></details>`;
    }).join("")}
    <small>Checked every 15 minutes. Counts use complete intervals.</small>
  </article>`;
}
