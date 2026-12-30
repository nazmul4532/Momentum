import {escapeText} from "./pages.js";
import {memberEmails} from "./storage.js";

const size=10, batch=100;
const base="/beta/admin?tab=users";
const date=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Dhaka",dateStyle:"medium"});
const time=new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Dhaka",timeStyle:"short"});
const attr=value=>escapeText(value).replaceAll('"',"&quot;");
const number=value=>/^\d{1,7}$/.test(value)?Number(value):0;
const statuses=["all","active","disabled"];
const url=(status,page)=>base+(status==="all"?"":"&amp;status="+status)+(page?"&amp;page="+page:"");

function memberRow({code,created,disabled,email,unreadable},back) {
  const id=attr(code), joined=created*1000;
  const identity=email?escapeText(email):"Email unavailable";
  const action=(op,title,explanation,button)=>`<details class="danger">
    <summary>${title}</summary><p>${explanation}</p>
    <form method="post" action="${back}">
      <input type="hidden" name="code" value="${id}">
      <label>Type <code>${id}</code> to confirm<input name="confirm" required autocomplete="off" pattern="${id}"></label>
      <button name="op" value="${op}">${button}</button>
    </form></details>`;
  return `<details class="member" name="member">
    <summary><bdi>${identity}</bdi><small>Joined ${date.format(joined)}</small>
      <span class="pill ${disabled?"":"ok"}">${disabled?"Disabled":"Active"}</span>
      <span class="manage">Manage</span></summary>
    <div class="memberActions">
      <div class="row"><span>Account code <code>${id}</code></span><small>${time.format(joined)} Dhaka</small></div>
      ${email?"":'<p class="warn">'+(unreadable?"Email could not be read.":"Email pending Google sign-in.")+" Verify the member’s account code first.</p>"}
      ${disabled?`<form method="post" action="${back}"><input type="hidden" name="code" value="${id}">
        <button name="op" value="enable">Restore access</button></form>`:
        action("disable","Disable access","Signs out every device and blocks sign-in until restored.","Confirm disable")}
      ${action("delete","Delete account","Permanently erases this account and its synced data. They can sign up again. Disable access to block sign-in.","Delete permanently")}
    </div></details>`;
}

// Search a bounded set of encrypted identities. Never put the search term in a URL.
export async function directory(env,subject,params) {
  const query=(params.get("q")||"").trim().slice(0,254);
  const status=statuses.includes(params.get("status"))?params.get("status"):"all";
  const counts=await env.DB.prepare("SELECT count(*) n,coalesce(sum(disabled),0) disabled FROM accounts WHERE subject<>?")
    .bind(subject).first();
  const totals=[counts.n,counts.n-counts.disabled,counts.disabled];
  const count=totals[statuses.indexOf(status)];
  const clamp=(n,total,limit)=>Math.min(number(n),Math.max(0,Math.ceil(total/limit)-1));
  const block=query?clamp(params.get("block"),count,batch):0;
  let page=query?0:clamp(params.get("page"),count,size);
  const offset=query?block*batch:page*size;
  const rows=await env.DB.prepare(
    "SELECT a.code,a.created,a.disabled,r.data FROM accounts a LEFT JOIN records r "+
    "ON r.account=a.code AND r.slot='admin-email' WHERE a.subject<>? AND (?=-1 OR a.disabled=?) "+
    "ORDER BY a.created DESC,a.code LIMIT ? OFFSET ?"
  ).bind(subject,statuses.indexOf(status)-1,statuses.indexOf(status)-1,query?batch:size,offset).all();
  await memberEmails(env,rows.results);
  const term=query.toLowerCase();
  const matches=query?rows.results.filter(row=>[row.email||"",row.code].some(v=>v.toLowerCase().includes(term))):rows.results;
  const total=query?matches.length:count;
  if(query) page=clamp(params.get("page"),total,size);
  const visible=query?matches.slice(page*size,(page+1)*size):matches;
  const link=(text,index,group=block)=>query?
    `<form method="post" action="${base}"><input type="hidden" name="q" value="${attr(query)}">
      <input type="hidden" name="status" value="${status}"><input type="hidden" name="block" value="${group}">
      <input type="hidden" name="page" value="${index}"><button class="secondary" name="op" value="search">${text}</button></form>`:
    `<a href="${url(status,index)}">${text}</a>`;
  const pager=total>size?`<div class="pager">${page?link("Previous page",page-1):""}
    <small>Page ${page+1} of ${Math.ceil(total/size)}</small>
    ${(page+1)*size<total?link("Next page",page+1):""}</div>`:"";
  return `<article class="directory">
    <div class="row"><h2>User management</h2><small>${counts.n} members · Admin excluded</small></div>
    <form class="findMember" action="${base}" method="post" role="search">
      <input type="search" name="q" value="${attr(query)}" maxlength="254" aria-label="Email or account code" placeholder="Email or account code" autocomplete="off">
      <select name="status" aria-label="Account status">${["All","Active","Disabled"].map((name,i)=>
        `<option value="${statuses[i]}" ${statuses[i]===status?"selected":""}>${name} (${totals[i]})</option>`).join("")}</select>
      <button name="op" value="search">Search</button>
    </form>
    ${query||status!=="all"?`<div class="row"><b>${total} ${total===1?"match":"matches"}</b><a href="${base}">Clear filters</a></div>`:""}
    ${query&&count>batch?`<div class="pager">${block?link("Search previous group",0,block-1):""}
      <small>Searched ${offset+1} to ${offset+rows.results.length} of ${count}</small>
      ${offset+batch<count?link("Search next group",0,block+1):""}</div>`:""}
    ${visible.map(row=>memberRow(row,url(status,query?0:page))).join("")||`<p>${counts.n?"No matching members.":"No other members yet."}</p>`}
    ${pager}</article>`;
}
