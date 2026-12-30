// Private, read-only pickup of ciphertext and fixed operational summaries.
// Writes only the authenticated poll time and a verification receipt for the current archive.
import {digest} from "./google.js";
import {rules} from "./monitor.js";

const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export async function pickup(req,env) {
  const denied=()=>new Response(null,{status:404,headers});
  const bearer=req.headers.get("Authorization")||"";
  if (!env.PICKUP_HASH || req.headers.has("Origin") ||
      !/^Bearer [a-f0-9]{64}$/.test(bearer) ||
      await digest(bearer.slice(7))!==env.PICKUP_HASH) return denied();
  if (!(await env.LOGIN_LIMIT.limit({key:"archive-pickup"})).success)
    return new Response(null,{status:429,headers});
  const db=env.DB;
  const version=(await db.prepare("SELECT status FROM service_health WHERE name=?")
    .bind("archive").first())?.status;
  const current=/^[a-f0-9]{64}$/.test(version||"");
  if (req.method==="POST" && current && req.headers.get("X-Verified-Archive")===version) {
    const row=await db.prepare(`INSERT OR REPLACE INTO service_health SELECT 'drive',unixepoch(),'ok'
      FROM service_health WHERE name='archive' AND status=? RETURNING checked`).bind(version).first();
    return new Response(null,{status:row?204:409,headers});
  }
  if (req.method!=="GET") return denied();
  if (req.headers.get("Accept")==="application/octet-stream") {
    if (!current) return denied();
    const {results}=await db.prepare("SELECT payload FROM archive_stage WHERE version=? ORDER BY part LIMIT 168")
      .bind(version).all();
    if (!results.length) return denied();
    const data=results.map(r=>r.payload).join("");
    if (!/^[0-9a-f]+$/.test(data)||data.length>4000000||data.length%2) return denied();
    const bytes=new Uint8Array(data.length/2);
    for(let i=0;i<bytes.length;i++) bytes[i]=parseInt(data.slice(i*2,i*2+2),16);
    return new Response(bytes,{headers:{...headers,"Content-Type":"application/octet-stream"}});
  }
  const {results}=await db.prepare("SELECT name,checked,status FROM service_health WHERE checked<=?")
    .bind(Math.floor(Date.now()/1000)).all();
  const latest=results.find(r=>r.name==="scheduler")?.checked || 0;
  const active=Object.keys(rules).filter(k=>results.some(r=>r.name==="rule/"+k && r.status==="on"));
  const observed={}, times={};
  const snapshot=results.find(r=>r.name==="rule-snapshot" && r.checked===latest);
  const checks=snapshot?JSON.parse(snapshot.status):{};
  for(const k of Object.keys(rules)) {
    const value=checks[k]?.value;
    if(typeof value==="string" && value.length<=100) observed[k]=value;
    const time=results.find(r=>r.name==="rule/"+k)?.checked;
    if(Number.isSafeInteger(time)) times[k]=time;
  }
  if(req.headers.get("X-Momentum-Client")==="mail-v2")
    await db.prepare("INSERT OR REPLACE INTO service_health VALUES('mail-poll',?, 'ok')").bind(Math.floor(Date.now()/1000)).run();
  return Response.json({version:current?version:null,latest,active,observed,times},{headers});
}
