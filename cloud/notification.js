import {rules,highPriority} from "./alert-rules.js";

export const guidance = {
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

export const filters={host:"GPU",failover:"GPU",busy:"GPU",security:"Access",errors:"Issues",
  limits:"Issues",slow:"AI",quota:"AI",backup:"Backup",drive:"Drive"};

export const definitions=Object.fromEntries(Object.keys(rules).map(k=>
  [k,[...guidance[k],rules[k],filters[k],highPriority(k)]]));
Object.assign(definitions,{
  scheduler:["Monitoring overdue","Check the scheduled Worker and its latest run.","No successful check for 35 minutes","All",true],
  pickup:["Site or Drive verification failed","Check script executions and the latest verified archive before replacing any files.","Two consecutive failed checks","Drive",true],
  test:["Notification check","Confirm this message arrived in the intended inbox or chat.","Manual admin test","All",false],
  setup:["Drive connected","Keep the script private and your recovery keys separate.","Setup complete. Drive copy verified.","Drive",false]
});

// These two pure functions also run inside the private Google script.
export function alertNotice_(defs,origin,{changes=[],observed={},t=Math.floor(Date.now()/1000),remaining=[]}={}) {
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

export function alertMail_(notice) {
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

export function teamsCard(notice) {
  const line=(text,style={})=>({type:"TextBlock",wrap:true,text,...style});
  const colors={High:"Attention",Warning:"Warning",Resolved:"Good",Connected:"Good",Test:"Accent"};
  const card={type:"AdaptiveCard",version:"1.2",body:[
    line("MOMENTUM   /   OPERATIONS",{size:"Small",weight:"Bolder",isSubtle:true})
  ]};
  for(const r of notice.rows) {
    card.body.push({type:"Container",separator:true,spacing:"Medium",items:[
      line(r.status+" · "+r.title,{weight:"Bolder",size:"Medium",color:colors[r.status]}),
      {type:"FactSet",facts:[{title:r.status==="Resolved"?"Cleared":"Detected",value:r.at},
        {title:"Latest check",value:r.reading},{title:"Rule",value:r.rule}]},
      line("Next step",{size:"Small",weight:"Bolder",isSubtle:true}),
      line(r.action,{spacing:"Small"})
    ]});
  }
  if(notice.other) card.body.push(line(notice.other,{weight:"Bolder",separator:true}));
  card.body.push(line("Production · Checked "+notice.at,{size:"Small",isSubtle:true,separator:true}));
  card.actions=notice.links.map(([title,url])=>({type:"Action.OpenUrl",title,url}));
  return {type:"message",attachments:[{contentType:"application/vnd.microsoft.card.adaptive",contentUrl:null,content:card}]};
}
