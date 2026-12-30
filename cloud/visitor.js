import {random,digest} from "./google.js";
import {dataKey,open,seal} from "./storage.js";
import {escapeText as esc,authStyle} from "./pages.js";

const topics=["Sign-in problem","Disabled account","Privacy request","Guardian question"];
const now=()=>Math.floor(Date.now()/1000);
const valid=s=>typeof s==="string" && s.trim().length>0 && s.length<=500 && !/[\p{Cc}\p{Bidi_Control}]/u.test(s.replace(/[\n\r\t]/g,""));
const page=content=>`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Momentum</title>
<link rel="stylesheet" href="/font.css"><style>${authStyle}
body{grid-template-columns:minmax(0,1fr);padding:14px}main{overflow-wrap:anywhere;width:min(480px,100%);padding:22px}
input,textarea,select{display:block;font:inherit;width:100%;color:inherit;background:transparent;border:1px solid #8889;border-radius:10px;padding:10px;margin:4px 0 12px}
option{color:#171826;background:white}code{display:block;padding:14px;background:#8268ee20;user-select:all}
p{margin-bottom:12px}h1{font-size:1.5rem}small{margin-bottom:12px}nav{display:flex;justify-content:space-between}
</style></head><body><main><nav><a href="/beta">← Sign in</a><a href="/privacy">Privacy policy</a></nav>
${content}</main></body></html>`;
const home='<p><a href="/beta/help">Return to help</a></p>';
const forms=`<h1>Sign-in help</h1><p>Choose the Google account you used to join. For a lost Google login, try <a href="https://accounts.google.com/signin/recovery" rel="noreferrer">Google recovery</a>.</p>
<details><summary>Check a reply</summary><form method="post" autocomplete="off">
<label>Private ticket code<input name="ticket" required maxlength="43" autocapitalize="off" spellcheck="false"></label>
<button name="op" value="read">View reply</button></form></details>
<form method="post"><label>Topic<select name="topic">${topics.map(t=>"<option>"+t+"</option>").join("")}</select></label>
<label>Message<textarea name="message" rows="3" maxlength="500" required></textarea></label>
<small>Leave out passwords, login codes, health details and ID documents. The admin can read this request. Tickets expire in 14 days. A ticket cannot prove account ownership.</small>
<button name="op" value="send">Send request</button></form>`;

export async function visitorHelp(req,env,form,reply){
  if(req.method==="GET") return reply(200,page(forms));
  const key="visitor:"+await digest(req.headers.get("CF-Connecting-IP")||"unknown");
  if(!(await env.LOGIN_LIMIT.limit({key})).success)
    return reply(429,page("<p>Try again later.</p>"+home));
  const op=form.get("op"),code=form.get("ticket")?.trim();
  if(op==="read"){
    const id=await digest("visitor/"+(code||""));
    const row=await env.DB.prepare("SELECT data FROM visitor_help WHERE id=? AND expires>?").bind(id,now()).first();
    if(!row) return reply(404,page("<p>Invalid or expired code.</p>"+home));
    const ticket=await decode(env,id,row);
    return reply(200,page(`<h1>${esc(ticket.topic)}</h1><p>${esc(ticket.answer||"Waiting for an admin reply. Check back with your code.")}</p>${home}`));
  }
  const topic=form.get("topic"),message=form.get("message");
  if(op!=="send"||!topics.includes(topic)||!valid(message))
    return reply(400,page('<p role="alert">Choose a topic and enter up to 500 characters.</p>'+forms));
  if(!env.ADMIN_SUBJECT||!env.DATA_KEY) return reply(503,page("<p>Support unavailable.</p>"+home));
  const secret=random(),id=await digest("visitor/"+secret);
  const data=await encode(env,id,{topic,message:message.trim()});
  const t=now();
  const saved=await env.DB.prepare(`INSERT INTO visitor_help(id,expires,data)
    SELECT ?,?,? WHERE (SELECT count(*) FROM visitor_help WHERE expires>?)<200
    AND (SELECT count(*) FROM visitor_help WHERE expires>?)<30 RETURNING id`)
    .bind(id,t+14*86400,data,t,t+13*86400).first();
  if(!saved) return reply(429,page("<p>Inbox busy. Try again later.</p>"+home));
  return reply(201,page(`<h1>Request sent</h1><p>Save this private code. Anyone with it can read the reply.</p>
    <code>${secret}</code><p>Open Help → Check a reply within 14 days. We can’t recover lost codes.</p>${home}`));
}

async function encode(env,id,ticket){
  return seal(await dataKey(env),"visitor/"+id,JSON.stringify(ticket));
}
async function decode(env,id,row){
  return JSON.parse(await open(await dataKey(env),"visitor/"+id,row));
}

export async function visitorInbox(env,params){
  const page=Math.max(0,Math.min(19,Number.parseInt(params.get("page"),10)||0));
  const {results}=await env.DB.prepare("SELECT * FROM visitor_help WHERE expires>? ORDER BY answered,expires,id LIMIT 11 OFFSET ?").bind(now(),page*10).all();
  const items=await Promise.all(results.slice(0,10).map(async row=>{
    const t=await decode(env,row.id,row);
    return `<details class="ticket"><summary>${esc(t.topic)} · ${t.answer?"Answered":"New"} · ${new Date((row.expires-14*86400)*1000).toISOString().slice(0,10)} UTC</summary>
      <p>${esc(t.message)}</p>${t.answer?"<b>Reply</b><p>"+esc(t.answer)+"</p>":
      `<form method="post" action="/beta/admin?tab=support"><input type="hidden" name="id" value="${row.id}">
      <label>General guidance only<textarea name="answer" required maxlength="500" rows="3"></textarea></label>
      <button name="op" value="visitor">Send reply</button></form>`}</details>`;
  }));
  const link=(n,label)=>`<a href="/beta/admin?tab=support&amp;visitors=1&amp;page=${n}">${label}</a>`;
  return `<article><h2>Signed-out requests</h2><a href="/beta/admin?tab=support">Member inbox</a>
  <p>Unverified visitors. Never confirm an account, share data or change access based on a ticket.</p>
  ${items.join("")||"<p>No requests.</p>"}${page?link(page-1,"Previous page"):""} ${results.length>10?link(page+1,"Next page"):""}</article>`;
}

export async function answerVisitor(env,form){
  const id=form.get("id"),answer=form.get("answer");
  if(!/^[a-zA-Z0-9_-]{43}$/.test(id||"")||!valid(answer)) return false;
  const row=await env.DB.prepare("SELECT data FROM visitor_help WHERE id=? AND answered=0 AND expires>?").bind(id,now()).first();
  if(!row) return false;
  const data=await encode(env,id,{...await decode(env,id,row),answer:answer.trim()});
  return !!await env.DB.prepare("UPDATE visitor_help SET data=?,answered=1 WHERE id=? AND answered=0 AND expires>? RETURNING id")
    .bind(data,id,now()).first();
}
