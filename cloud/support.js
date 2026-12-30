// One encrypted thread per signed-in account. No body, email or account in logs.
import {escapeText} from "./pages.js";
import {readPayload,seal,open,dataKey,memberEmails} from "./storage.js";

const topics=["General","Technical issue","Privacy","Delete my account"];
const ttl=30*86400;
const now=()=>Math.floor(Date.now()/1000);
const json=(value,status=200)=>Response.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
const error=(message,status)=>json({error:message},status);
const valid=text=>typeof text==="string" && text.trim().length>0 && text.length<=1000 &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text);
async function read(env,code) {
  const row=await env.DB.prepare("SELECT data,revision FROM records WHERE account=? AND slot='support'").bind(code).first();
  if(!row) return null;
  return {...JSON.parse(await open(await dataKey(env),code+"/support",row)),version:row.revision};
}

export async function support(req,env,user,sessionId) {
  if(!user || req.headers.get("X-Momentum-Account")!==user.code) return error("Sign in again.",401);
  if(!env.DATA_KEY || !env.ADMIN_SUBJECT) return error("Support is unavailable.",503);
  if(env.SAVE_LIMIT && !(await env.SAVE_LIMIT.limit({key:"support:"+user.subject})).success)
    return error("Please try again later.",429);
  const input=await readPayload(req,6000).catch(()=>null);
  if(!input) return error("Invalid request.",400);
  const {code}=user;
  const previous=await read(env,code);
  const time=now();
  const current=previous && previous.version>time-ttl ? previous : null;
  if(input.op==="read") return json({ticket:current});
  if(input.op!=="send" || !topics.includes(input.topic) || !valid(input.message))
    return error("Choose a topic and enter up to 1,000 characters.",400);
  if(current && (!current.answer || input.version!==current.version))
    return error("Your request changed. Reopen Contact us to review it.",409);
  const ticket={topic:input.topic,message:input.message.trim(),sent:time};
  const blob=await seal(await dataKey(env),code+"/support",JSON.stringify(ticket));
  const version=Math.max(time,(previous?.version||0)+1);
  const result=await env.DB.prepare(`INSERT INTO records(account,slot,revision,data)
    SELECT code,'support',?,? FROM accounts JOIN sessions USING(subject)
    WHERE code=? AND disabled=0 AND id=? AND expires>unixepoch()
    ON CONFLICT(account,slot) DO UPDATE SET data=excluded.data, revision=excluded.revision
    WHERE records.revision=? RETURNING revision`).bind(version,blob,code,sessionId,previous?.version||0).first();
  if(!result) return error("Request changed. Reopen Contact us.",409);
  return json({ticket:{...ticket,version}},201);
}

export async function replyToTicket(env,form) {
  const code=form.get("code"),answer=form.get("answer"),version=Number(form.get("version"));
  if(!/^[a-zA-Z0-9_-]{12}$/.test(code||"") || !valid(answer)) return false;
  const ticket=await read(env,code);
  if(!ticket || ticket.answer || version!==ticket.version || version<=now()-ttl) return false;
  const body={topic:ticket.topic,message:ticket.message,sent:ticket.sent,answer:answer.trim()};
  const blob=await seal(await dataKey(env),code+"/support",JSON.stringify(body));
  return !!await env.DB.prepare("UPDATE records SET data=?,revision=? WHERE account=? AND slot='support' AND revision=? RETURNING revision")
    .bind(blob,Math.max(now(),version+1),code,version).first();
}

export async function inbox(env,params) {
  const page=Math.max(0,Math.min(99999,Number.parseInt(params.get("page"),10)||0));
  const {results}=await env.DB.prepare(`SELECT r.account code,r.data message,r.revision,e.data
    FROM records r LEFT JOIN records e ON e.account=r.account AND e.slot='admin-email'
    WHERE r.slot='support' AND r.revision>? ORDER BY r.revision DESC,r.account LIMIT 11 OFFSET ?`)
    .bind(now()-ttl,page*10).all();
  const rows=results.slice(0,10);
  if(rows.length) await memberEmails(env,rows);
  const items=await Promise.all(rows.map(async row=>{
    const {code,revision}=row;
    const ticket=JSON.parse(await open(await dataKey(env),code+"/support",{data:row.message}));
    const stamp=new Date(ticket.sent*1000).toLocaleString("en-GB",{timeZone:"Asia/Dhaka"});
    return `<details class="ticket"><summary><b>${escapeText(ticket.topic)}</b> · ${ticket.answer?"Answered":"New"}<br>
      ${escapeText(row.email||code)} · ${stamp} Dhaka</summary>
      <small>Account <code>${escapeText(code)}</code></small><p>${escapeText(ticket.message)}</p>
      ${ticket.answer?`<b>Your reply</b><p>${escapeText(ticket.answer)}</p>`:
        `<form method="post" action="/beta/admin?tab=support">
          <input type="hidden" name="code" value="${escapeText(code)}"><input type="hidden" name="version" value="${revision}">
          <label>Reply in Momentum<textarea name="answer" maxlength="1000" required rows="4"></textarea></label>
          <button name="op" value="reply">Send reply</button></form>`}</details>`;
  }));
  const link=(n,label)=>`<a href="/beta/admin?tab=support&amp;page=${n}">${label}</a>`;
  return `<article><h2>Support</h2><a href="/beta/admin?tab=support&amp;visitors=1">Signed-out requests</a><p>Replies appear in Help center. Review deletion requests separately in Users.</p>
    ${items.join("")||"<p>No requests on this page.</p>"}<div class="row">${page?link(page-1,"Previous page"):""}${results.length>10?link(page+1,"Next page"):""}</div></article>`;
}
