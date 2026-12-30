import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, SignJWT } from "jose";
import { digest, verifyIdentity, exchange } from "./google.js";
import {harness,origin,ok} from "./fixtures.js";

import {page} from "./pages.js";
import {termsDate, termsSections} from "../web/terms.mjs";

test("returning sign-in keeps legal links without a registration form", () => {
  const html = page(false, true);
  assert.match(html,/Continue with Google/);
  assert.equal(html.match(/<button/g).length,1);
  assert.doesNotMatch(html,/New here|Create account/);
  assert.doesNotMatch(html,/type="checkbox"|<details>|By continuing/);
});

test("signed synthetic Google token checks issuer, audience, age, nonce and subject", async () => {
  assert.notEqual(await digest("a"), await digest("b"));
  assert.equal((await digest("a")).length, 43);
  const keys = await generateKeyPair("RS256");
  const token = (overrides) =>
    new SignJWT({
      sub: "id",
      nonce: "once",
      iss: "https://accounts.google.com",
      aud: "test",
      ...overrides,
    })
      .setIssuedAt()
      .setExpirationTime("2m")
      .setProtectedHeader({ alg: "RS256" })
      .sign(keys.privateKey);
  assert.equal(
    await verifyIdentity(await token({}), "test", "once", keys.publicKey),
    await digest("google:id"),
  );
  for (const [email, email_verified, expected] of [
    ["person@example.org", true, "person@example.org"],
    ["person@example.org", false, undefined],
    ["bad address", true, undefined],
    ["person@example.org", "false", undefined]
  ]) {
    const contact = {}, profile = {};
    await verifyIdentity(await token({email, email_verified}), "test", "once", keys.publicKey, profile, contact);
    assert.equal(contact.email, expected);
    assert.deepEqual(profile, {});
  }
  const hints = {};
  await verifyIdentity(await token({given_name:"A",family_name:"B"}), "test", "once", keys.publicKey, hints);
  assert.deepEqual(hints,{firstName:"A",lastName:"B"});
  for (const diff of [
    { aud: "other" },
    { iss: "wrong" },
    { nonce: "wrong" },
    { sub: "" },
    { azp: "other" },
  ])
    await assert.rejects(
      verifyIdentity(await token(diff), "test", "once", keys.publicKey),
    );
});

test("session bound flow, single use, expiry and account-scoped logout", async () => {
  const { request, login, start, db, ask } = harness();
  const a = await start(),
    b = await start();
  const callback = (c) => request(a.path + "one", c);
  assert.equal(
    (await callback(b.cookie)).headers.get("Location"),
    "/beta?retry=1",
  );
  assert.equal((await callback(a.cookie)).headers.get("Location"), "/beta/signup");
  assert.equal(
    (await callback(a.cookie)).headers.get("Location"),
    "/beta?retry=1",
  );
  const first = await login("one"),
    second = await login("two"),
    same = await login("one");
  assert.equal(
    (
      await request("/beta/logout", first, "", {
        Origin: "https://elsewhere.example",
      })
    ).status,
    403,
  );
  assert.equal((await request("/beta/logout", first, "")).status, 303);
  for (const id of [first, same, ""]) assert.equal((await ask(id)).status, 303);
  assert.equal((await ask(second)).status, 200);
  db.exec("UPDATE sessions SET expires=0");
  assert.equal((await ask(second)).status, 303);
});
test("disabled bindings, payload constraints, provider outages, escaped text and retention", async () => {
  const { db, env, ask, request, login, worker } = harness();
  const sid = await login("a");
  assert.equal((await ask(sid, "x".repeat(481))).status, 400);
  assert.equal(
    (await request("/beta/ask", sid, "question=q&data=p")).status,
    400,
  );
  assert.equal(
    (
      await request("/beta/ask", sid, "question=q", {
        "Content-Length": "7000",
      })
    ).status,
    413,
  );
  const response = await ask(sid, "<em>example</em>");
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.match(await response.text(), /&lt;em&gt;example/);
  env.AI.run = async () => {
    throw Error("test");
  };
  assert.equal((await ask(sid)).status, 503);
  env.AI_ENABLED = "no";
  assert.equal((await ask(sid)).status, 503);
  assert.equal(db.prepare("SELECT used FROM budgets").get().used, 2);
  db.exec("UPDATE budgets SET day=0;UPDATE sessions SET expires=0");
  await worker.scheduled({}, env);
  for (const table of ["budgets", "sessions"])
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM " + table).get().n, 0);
  env.LOGIN_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await request("/beta/login", "", "")).status, 429);
  env.BETA_ENABLED = "no";
  assert.equal((await request("/beta")).status, 503);
  assert.equal((await request("/api/models")).status, 503);
});
test("concurrent per-account and global caps, no reset on re-login", async () => {
  const { login, ask, env, db } = harness();
  const id = await login("a");
  const attempts = await Promise.all(Array.from({ length: 42 }, () => ask(id)));
  assert.equal(attempts.filter((r) => r.status === 200).length, 40);
  assert.equal((await ask(await login("a"))).status, 429);
  const all = await Promise.all(
    Array.from({ length: 12 }, (_, n) => login("user" + n)),
  );
  const responses = await Promise.all(
    all.flatMap((v) => Array.from({ length: 20 }, () => ask(v))),
  );
  assert.equal(responses.filter((r) => r.status === 200).length, 210);
  assert.equal(db.prepare("SELECT SUM(used) n FROM budgets").get().n, 250);
  env.ASK_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await ask(id)).status, 429);
});
test("expired sign-in flow and disabled guest entry never create a session", async () => {
  const { db, start, request, env, login } = harness();
  const { path, cookie } = await start();
  db.exec("UPDATE flows SET expires=0");
  const r = await request(path + "expired", cookie);
  assert.equal(r.headers.get("Location"), "/beta?retry=1");
  assert.equal(r.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sessions").get().n, 0);
  assert.equal(
    (await request("/beta")).headers.get("Referrer-Policy"),
    "same-origin",
  );
  env.ASSETS = {
    fetch: async () => new Response("<main>__AI__</main>"),
  };
  assert.equal((await request("/")).headers.get("Location"), "/beta");
  const sid = await login("tester");
  assert.match(await (await request("/", sid)).text(), /<main>yes<\/main>/);
  for (const path of ["/guest.css", "/momentum.js", "/momentum.css"]) {
    assert.equal((await request(path)).status, 403);
    assert.match(
      (await request(path, sid)).headers.get("Cache-Control"),
      /no-store/,
    );
  }
  env.GOOGLE_CLIENT_SECRET = "";
  assert.doesNotMatch(await (await request("/")).text(), /<main>yes<\/main>/);
  assert.equal((await request("/beta/login", "", "")).status, 503);
});

test("open signup, admin isolation, disable, restore, delete and fresh registration", async () => {
  const { db, env, request, start, login, ask } = harness();
  const person = await login("first"),
    other = await login("second"),
    owner = await login("admin");
  assert.equal((await request("/beta/admin", person)).status, 403);
  env.ADMIN_SUBJECT = await digest("synthetic:admin");
  const subject = await digest("synthetic:first");
  const { code } = db
    .prepare("SELECT code FROM accounts WHERE subject=?")
    .get(subject);
  const manage = (op, sid = owner, confirm = code) =>
    request(
      "/beta/admin",
      sid,
      "op=" + op + "&code=" + code + "&confirm=" + confirm,
    );
  assert.equal((await manage("delete", person)).status, 403);
  assert.match(
    await (await request("/beta/admin?tab=users", owner)).text(),
    new RegExp(code),
  );
  assert.equal((await ask(person)).status, 200);
  assert.equal((await manage("disable")).status, 303);
  assert.equal((await ask(person)).status, 303);
  const flow = await start();
  assert.equal((await request(flow.path + "first", flow.cookie)).status, 403);
  assert.equal((await manage("enable")).status, 303);
  const fresh = await login("first");
  assert.equal((await manage("delete", owner, "wrong")).status, 400);
  assert.equal((await manage("delete")).status, 303);
  for (const table of ["sessions", "accounts", "budgets"])
    assert.equal(
      db
        .prepare("SELECT COUNT(*) n FROM " + table + " WHERE subject=?")
        .get(subject).n,
      0,
    );
  assert.equal(db.prepare("SELECT used FROM retired_usage").get().used, 1);
  assert.equal((await ask(fresh)).status, 303);
  assert.equal((await ask(other)).status, 200);
  await login("first");
  assert.equal((await manage("delete")).status, 404);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM accounts").get().n, 3);
});

test("unavailable inference keeps workout access and never renders internal reasoning", async () => {
  const { login, ask, env, request } = harness();
  const sid = await login("tester");
  env.ASSETS = { fetch: async () => new Response("workouts") };
  env.AI.run = async () => ({
    choices: [{ message: { reasoning_content: "internal" } }],
  });
  const result = await ask(sid);
  assert.equal(result.status, 503);
  assert.doesNotMatch(await result.text(), /internal/);
  assert.equal((await request("/", sid)).status, 200);
});

test("Google token exchange uses Worker-supported redirects and rejects redirection", async (t) => {
  const { env } = harness();
  const post = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://oauth2.googleapis.com/token");
    assert.equal(options.redirect, "manual");
    assert.equal(
      new URLSearchParams(options.body).get("redirect_uri"),
      origin + "/beta/callback",
    );
    return new Response(null, {
      status: 302,
      headers: { Location: "https://elsewhere.example" },
    });
  });
  await assert.rejects(exchange(env, "code", "verifier", "nonce"), /G4/);
  assert.equal(post.mock.callCount(), 1);
});
test("hosted chat accepts only the signed-in tab and returns plain JSON", async () => {
  const { login, ask, request, db } = harness();
  const sid = await login("member");
  const headers = { Accept: "application/json", "X-Momentum-Account": "old" };
  assert.equal(
    (await request("/beta/ask", sid, "question=Hi", headers)).status,
    403,
  );
  headers["X-Momentum-Account"] = db
    .prepare("SELECT code FROM accounts")
    .get().code;
  const answer = await request("/beta/ask", sid, "question=Hi", headers);
  assert.deepEqual(await answer.json(), { reply: "Hi" });
});

test("encrypted saves, revision conflicts, diary isolation, disable and erasure", async () => {
  const { db, env, request, login } = harness();
  env.DATA_KEY = Buffer.from(
    crypto.getRandomValues(new Uint8Array(32)),
  ).toString("base64");
  const a = await login("writer"),
    b = await login("other"),
    admin = await login("operator");
  env.ADMIN_SUBJECT = await digest("synthetic:operator");
  const code = async (id) =>
    db
      .prepare("SELECT code FROM accounts WHERE subject=?")
      .get(await digest("synthetic:" + id)).code;
  const first = await code("writer"),
    second = await code("other");
  const save = (sid, who, data) =>
    request("/beta/store", sid, JSON.stringify(data), {
      "Content-Type": "application/json",
      "X-Momentum-Account": who,
    });
  const fitness = {
    kind: "journal",
    revision: 0,
    state: { version: 1, profile: { name: "private test name", cat: "O'Miso & <Kit>" }, days: {} },
  };
  for (const profile of [{firstName:"X".repeat(41)},{lastName:123},{nickname:"x".repeat(19)}])
    assert.equal((await save(a, first, {...fitness,state:{...fitness.state,profile}})).status,400);
  const daily = {
    kind: "diary",
    op: "write",
    version: "",
    day: "2026-10-12",
    body: "private test note",
  };
  const read = { kind: "diary", day: daily.day };
  assert.equal((await save(b, first, daily)).status, 401);
  for (const cat of ["x".repeat(19), "🐈".repeat(10), "A\u202eB", "\ud800", {}, " "]) {
    for (const profile of [{cat}, {myCats: [{cat}]}]) {
      const invalid = {...fitness, state: {...fitness.state, profile}};
      assert.equal((await save(a, first, invalid)).status, 400);
    }
  }
  const posts = await Promise.all([
    save(a, first, fitness),
    save(a, first, fitness),
  ]);
  assert.deepEqual(posts.map((r) => r.status).sort(), [200, 409]);
  const { revision } = await (await save(a, first, { kind: "journal" })).json();
  assert.ok(revision > 0);
  const own = await (await save(a, first, { kind: "journal" })).json();
  assert.equal(own.state.profile.cat, "O'Miso & <Kit>");
  const other = await (await save(b, second, { kind: "journal" })).json();
  assert.equal(other.state, null);
  assert.equal((await save(a, first, { ...fitness, revision })).status, 200);
  assert.equal((await save(a, first, { ...fitness, revision })).status, 409);
  // The previous release encrypted literal UTF-8 text, including JSON-looking entries.
  const legacyDay = "2026-10-11";
  const legacyText = '["private test note","literal"]';
  const oldKey = await crypto.subtle.importKey("raw", Buffer.from(env.DATA_KEY, "base64"),
    "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({name:"AES-GCM",iv,
    additionalData:Buffer.from(first + "/" + legacyDay)}, oldKey, Buffer.from(legacyText));
  db.prepare("INSERT INTO records(account,slot,revision,data) VALUES(?,?,?,?)")
    .run(first, legacyDay, 42, Buffer.concat([iv,Buffer.from(encrypted)]));
  const legacyRead = {...read, day:legacyDay};
  assert.equal((await (await save(a, first, legacyRead)).json()).body, legacyText);
  assert.equal((await save(a, first, {...daily, day:legacyDay,version:42})).status,200);
  assert.deepEqual((await (await save(a, first, legacyRead)).json()).history,[legacyText]);
  assert.equal((await save(a, first, daily)).status, 200);
  assert.equal((await save(a, first, daily)).status, 409);
  const page = await (await save(a, first, read)).json();
  assert.equal(page.body, daily.body);
  assert.deepEqual((await (await save(b, second, read)).json()).days, []);
  assert.equal((await save(b, second, fitness)).status, 200);
  for (const r of db.prepare("SELECT data FROM records").all())
    assert.ok(!Buffer.from(r.data).includes("private test"));
  let version = page.version;
  for (let i = 0; i < 7; ++i) {
    const updated = await save(a, first, {...daily, body:String(i), version});
    assert.equal(updated.status, 200);
    version = (await updated.json()).version;
  }
  const autosave = await save(a, first, {...daily, body:"final", version, checkpoint:false});
  assert.equal(autosave.status, 200);
  version = (await autosave.json()).version;
  assert.deepEqual((await (await save(a, first, read)).json()).history, ["5","4","3","2","1"]);
  assert.deepEqual((await (await save(b, second, read)).json()).history, []);
  assert.equal((await save(a, first, {...daily, version:page.version})).status,409);
  const del = { ...read, op: "delete", version };
  assert.equal((await save(a, first, del)).status, 200);
  await save(a, first, daily);
  assert.deepEqual((await (await save(a, first, read)).json()).history, []);
  assert.equal((await save(a, first, del)).status, 409);
  await request("/beta/admin", admin, "op=disable&code=" + first + "&confirm=" + first);
  assert.equal((await save(a, first, read)).status, 401);
  assert.equal(
    (
      await request(
        "/beta/admin",
        admin,
        "op=delete&code=" + first + "&confirm=" + first,
      )
    ).status,
    303,
  );
  assert.deepEqual(
    db
      .prepare("SELECT account FROM records WHERE slot!='terms'")
      .all()
      .map((r) => r.account),
    [second],
  );
});

test("Legacy routing headers are restricted to the administrator",async()=>{
  const {env,db,request,login}=harness();
  const member=await login("gpu"), owner=await login("admin");
  env.ADMIN_SUBJECT=await digest("synthetic:admin");
  const code=db.prepare("SELECT code FROM accounts WHERE subject=?").get(await digest("synthetic:gpu")).code;
  const headers={Accept:"application/json","X-Momentum-Account":code};
  let calls=0;
  env.GPU={idFromName:n=>n,get:()=>({fetch:async url=>{
    calls++;
    if(url.endsWith("status"))return Response.json({enabled:false,connected:false});
    return new Response("test fallback");
  }})};
  assert.equal((await request("/relay")).status,403);
  assert.equal((await request("/beta/admin",member,"op=gpuOn")).status,403);
  assert.equal((await request("/beta/admin",owner,"op=gpuOn")).status,409);
  env.RELAY_TOKEN="synthetic";
  const send=(extra={})=>request("/beta/ask",member,"question=Example",{...headers,...extra});
  const control = (sid,op)=>request("/beta/admin?tab=ai",sid,"op="+op);
  const status = ()=>request("/beta/ai-status",member,"check=1",headers);
  assert.equal((await control(member,"aiPause")).status,403);
  assert.equal((await control(owner,"aiPause")).status,303);
  assert.equal((await status()).headers.get("X-Momentum-AI"),"paused");
  assert.equal((await control(member,"aiResume")).status,403);
  assert.equal((await send()).status,423);
  assert.equal((await control(owner,"gpuTest")).status,423);
  assert.equal(calls,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM budgets").get().n,0);
  assert.equal((await control(owner,"aiResume")).status,303);
  assert.equal((await status()).headers.get("X-Momentum-AI"),"0");
  const consent={"X-Momentum-Fallback":"allow"};
  assert.equal((await send(consent)).status,200);
  env.AI.run=async()=>{throw Error()};
  assert.equal((await send()).status,503);
  assert.equal(calls,0);
  // Even older clients that still send the consent header stay on Cloud.
  assert.equal((await send(consent)).status,503);
  assert.equal(calls,0);
  const ownerCode=db.prepare("SELECT code FROM accounts WHERE subject=?").get(env.ADMIN_SUBJECT).code;
  const r=await request("/beta/ask",owner,"question=Example",{...headers,...consent,"X-Momentum-Account":ownerCode});
  assert.equal((await r.json()).reply,"test fallback");
  assert.equal(calls,1);
  assert.equal((await request("/beta/admin",owner,"op=gpuOff")).status,303);
  assert.equal((await request("/beta/admin",owner,"op=gpuOn")).status,303);
});

test("Google name hints are automatic, temporary and session bound", async()=>{
  const {env,request,login,finish}=harness(async (_env,code,v,n,hints)=>{
    if(hints) Object.assign(hints,{firstName:"Sam",lastName:"Roy"});
    return digest("synthetic:"+code);
  });
  env.DATA_KEY=Buffer.alloc(32,7).toString("base64");
  env.ASSETS={fetch:async()=>new Response("__HINTS__")};
  assert.doesNotMatch(await (await request("/beta")).text(), /Suggest my name|name="profile"/);
  const first=await request("/beta/login","","");
  const params=new URL(first.headers.get("location")).searchParams;
  assert.equal(params.get("scope"),"openid email profile");
  const result=await request("/beta/callback?state="+params.get("state")+"&code=test",
    first.headers.get("Set-Cookie").split(";")[0]);
  const [,session,hint]=(await finish(result)).headers.getSetCookie().map(c=>c.split(";")[0]);
  assert.ok(hint && !hint.includes("Sam"));
  const response=await request("/",session+"; "+hint);
  assert.equal(JSON.parse(decodeURIComponent(await response.text())).firstName,"Sam");
  assert.match(response.headers.get("Set-Cookie"),/Max-Age=0/);
  assert.equal(await (await request("/",await login("other")+"; "+hint)).text(),"");
});

test("admin GPU-only requests never use Workers AI, even on failure",async()=>{
  const {env,db,request,login}=harness();
  const sid=await login("admin");
  const code=db.prepare("SELECT code FROM accounts").get().code;
  let paid=0, online=false, localReply="local reply";
  env.AI.run=async()=>{paid++;throw Error()};
  env.GPU={idFromName:n=>n,get:()=>({fetch:async()=>new Response(localReply,{status:online?200:503})})};
  env.RELAY_TOKEN="fixture";
  const ask=()=>request("/beta/ask",sid,"question=Hello",{
    Accept:"application/json","X-Momentum-Account":code,"X-Momentum-Fallback":"only"});
  assert.equal((await ask()).status,403);
  env.ADMIN_SUBJECT=await digest("synthetic:admin");
  assert.equal((await ask()).status,503);
  online=true;
  assert.equal((await (await ask()).json()).reply,"local reply");
  localReply="bad\u0000reply";
  assert.equal((await ask()).status,503);
  assert.equal(paid,0);
});

test("relay requires pinned host proof, fresh time and one-time use", async () => {
  const {GpuRelay,signedHost}=await import("./relay.js");
  const make=()=>crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
  const keys=await make(), other=await make();
  const memory=new Map();
  const storage={get:k=>memory.get(k),put:(k,v)=>memory.set(k,v),transaction:f=>f(storage)};
  const env={RELAY_PUBLIC_KEY:Buffer.from(await crypto.subtle.exportKey("raw",keys.publicKey)).toString("base64")};
  const instance=new GpuRelay({storage,blockConcurrencyWhile:f=>f()},env);
  env.GPU={idFromName:()=>0,get:()=>({fetch:(url,opts)=>instance.fetch(new Request(url,opts))})};
  const url=origin+"/relay";
  const stamp=Date.now();
  async function proof(host,time=stamp){
    const body=["Momentum-v2","GET",url,time].join("\n");
    const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},host.privateKey,new TextEncoder().encode(body));
    return new Request(url,{headers:{"X-Host-Time":String(time),"X-Host-Signature":Buffer.from(sig).toString("base64")}});
  }
  assert.equal(await signedHost(new Request(url),env),false);
  assert.equal(await signedHost(await proof(other),env),false);
  assert.equal(await signedHost(await proof(keys,stamp-60000),env),false);
  const good=await proof(keys);
  assert.equal(await signedHost(new Request(url+"/check",good),env),false);
  assert.equal(await signedHost(good,env),true);
  assert.equal(await signedHost(good,env),false);
});

test("verified email backfills only on sign-in and stays in admin", async () => {
  let email;
  const {db, env, login, request} = harness(async (_, id, verifier, nonce, hints, contact) => {
    contact.email = email;
    return digest("synthetic:" + id);
  });
  env.DATA_KEY = btoa("a".repeat(32));
  env.ADMIN_SUBJECT = await digest("synthetic:admin");
  const admin = await login("admin");
  await login("member");
  const page = async () => (await request("/beta/admin?tab=users", admin)).text();
  assert.match(await page(), /Email unavailable/);
  const {code} = db.prepare("SELECT code FROM accounts WHERE subject<>?").get(env.ADMIN_SUBJECT);
  email = "member@example.org";
  const member = await login("member");
  assert.equal((await request("/beta/admin", member)).status, 403);
  assert.match(await page(), /member@example.org/);
  const record = db.prepare("SELECT data FROM records WHERE account=? AND slot='admin-email'");
  assert.ok(!Buffer.from(record.get(code).data).includes(email));
  const response = await request("/beta/store",member,JSON.stringify({kind:"diary",day:"2026-12-30"}),
    {"X-Momentum-Account":code,"Content-Type":"application/json"});
  assert.deepEqual((await response.json()).days, []);
  const fitness = await request("/beta/store",member,JSON.stringify({kind:"journal"}),
    {"X-Momentum-Account":code,"Content-Type":"application/json"});
  assert.equal((await fitness.json()).state, null);
  email = "new@example.org";
  await login("member");
  assert.doesNotMatch(await page(), /member@example.org/);
  assert.match(await page(), /new@example.org/);
  assert.equal((await request("/beta/admin",admin,"op=disable&code="+code)).status,400);
  assert.equal((await request("/beta/admin",admin,"op=delete&code="+code+"&confirm="+code)).status,303);
  assert.equal(record.get(code), undefined);
});

test("validate context before accounting or inference and preserve multilingual text", async () => {
  const {env, db, request, login} = harness();
  const sid = await login("member");
  const headers = {Accept:"application/json",
    "X-Momentum-Account":db.prepare("SELECT code FROM accounts").get().code};
  let calls = 0;
  env.AI.run = async (_, {messages}) => {
    calls++;
    assert.deepEqual(messages.map(m=>m.role), ["system","user"]);
    return {response:messages[1].content};
  };
  const send = (details, kind="chat", question="আজ কী করব? 🐈‍⬛") =>
    request("/beta/ask", sid, new URLSearchParams({question,kind,
      details:typeof details === "string" ? details : JSON.stringify(details)}).toString(), headers);
  for (const invalid of ["{", [], null, {journal:"private"}, {email:"private"},
      {role:"system"}, {previous:[{}]}, {lastReply:"invalid\u202e"},
      {memories:["x".repeat(101)]}, {availableDumbbellsKg:[-1]}, {tone:"other"},
      {minutes:"10"}, {goals:Array(6).fill("x")}])
    assert.equal((await send(invalid)).status, 400);
  assert.equal((await send({}, "chat", "hi\u0000there")).status,400);
  assert.equal((await send({count:2,slots:["easy"],options:["walk"]},"week")).status,400);
  assert.equal(calls,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM budgets").get().n,0);
  const prefs = {style:"Dumbbells",availableDumbbellsKg:[2.5,5],minutes:30,
    companionName:"কিটি",tone:"Direct",memories:["short walks"],goals:["walk"],
    previous:["hello"],energy:"Steady",lastReply:"How are you?"};
  const response = await send(prefs);
  assert.equal(response.headers.has("X-Momentum-Provider"),false);
  assert.deepEqual(JSON.parse((await response.json()).reply),
    {question:"আজ কী করব? 🐈‍⬛",preferences:prefs});
  const plan = {count:1,options:["freehand","walk"],easeOff:false};
  assert.equal((await send(plan,"routine")).status,200);
  assert.equal((await send({...plan,count:2,slots:["strength","easy"],strengthDays:3},"week")).status,200);
  env.AI.run = async()=>({response:"invalid\u202e"});
  assert.equal((await send({})).status,503);
});

test("service counters, 15 minute alerts, recovery, no personal context, bounded retention", async () => {
  const {db,env,request,login,worker}=harness();
  const {record,sample,dashboard}=await import("./monitor.js");
  const t=1800000000;
  const sent=[];
  const transport=async(url,opts)=>{
    sent.push([url.hostname,opts.body]);
    return new Response("ok");
  };
  env.ALERT_EMAIL="receiver@example.org";
  env.RESEND_API_KEY="fixture";
  env.TEAMS_WEBHOOK="https://example.environment.api.powerplatform.com/test";
  db.prepare("INSERT INTO service_health VALUES('backup',?,'ok')").run(t);
  for (let i=0;i<3;i++)
    await record(env.DB,"/beta/ask",new Response("sensitive text",{status:503}),16000,t-100);
  await record(env.DB,"/beta/store",new Response("private"),17,t-700000);
  await sample(env,t,transport);
  await sample(env,t,transport);
  assert.equal(sent.length,2);
  assert.match(sent[0][1],/service failures/);
  const card=JSON.parse(sent[1][1]).attachments[0].content;
  assert.equal(card.actions[1].url,env.ORIGIN+"/beta/admin?tab=alerts");
  const target=new URL(card.actions[0].url);
  assert.equal(target.hash,"#logs");
  assert.equal(target.searchParams.get("tab"),"monitoring");
  assert.equal(target.searchParams.get("filter"),"All");
  assert.match(sent[1][1],/3 failures in 30 min/);
  const logs=await dashboard(env,t,"monitoring",target.searchParams);
  assert.match(logs,/Incident window/);
  assert.match(logs,/HTTP 503/);
  assert.match(logs,/Event #/);
  assert.doesNotMatch(logs,/sensitive text|fixture|private/);
  assert.match(sent[1][1],/High · Service failures/);
  assert.match(sent[1][1],/Warning · Slow AI replies/);
  assert.match(sent[1][1],/Next step/);
  assert.match(sent[1][1],/Dhaka/);
  assert.doesNotMatch(JSON.stringify(sent),/sensitive text|fixture|private/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM service_metrics").get().n,1);
  assert.match(await dashboard(env,t),/2 active/);
  await record(env.DB,"/beta/store",new Response("ok"),10,t+920);
  await sample(env,t+1800,transport);
  assert.equal(sent.length,2);
  assert.match(await dashboard(env,t+1800,"alerts"),/Awaiting success · AI/);
  await record(env.DB,"/beta/ask",new Response("ok"),40,t+1810);
  await sample(env,t+2700,transport);
  assert.equal(sent.length,4);
  assert.match(sent[2][1],/Resolved/);
  assert.match(sent[3][1],/Resolved · Service failures/);
  assert.match(sent[3][1],/No action needed/);
  await sample(env,t+2700000,transport);
  assert.doesNotMatch(await dashboard(env,t+2700000,"alerts"),/Resolved/);
  const admin=await login("owner"), member=await login("second");
  env.ADMIN_SUBJECT=await digest("synthetic:owner");
  assert.equal((await request("/beta/admin",member)).status,403);
  assert.match(await (await request("/beta/admin",admin)).text(), /Service health/);
});

test("failed notifications retry twice and stay independent of access and sync", async()=>{
  const {db,env}=harness();
  const {sample}=await import("./monitor.js");
  env.ALERT_EMAIL="receiver@example.org";
  env.RESEND_API_KEY="fixture";
  env.TEAMS_WEBHOOK="https://example.org/invalid";
  let n=0;
  for (let i=0;i<5;i++) await sample(env,1800000000+i*900, async()=>{
    n++; throw Error("service offline");
  });
  assert.equal(n,3);
  const row=db.prepare("SELECT email,teams FROM service_events").get();
  assert.equal(row.email,"failed");
  assert.equal(row.teams,"failed");
});

test("Drive pickup is off by default, serves only ciphertext and checks the receipt", async()=>{
  const {env,request,db}=harness();
  const token="b".repeat(64);
  const headers={Authorization:"Bearer "+token};
  const path="/ops/pickup";
  assert.equal((await request(path,"",undefined,headers)).status,404);
  env.PICKUP_HASH=await digest(token);
  assert.equal((await request(path)).status,404);
  const version="1".repeat(64);
  db.prepare("INSERT INTO service_health VALUES('archive',1,?)").run(version);
  db.prepare("INSERT INTO archive_stage VALUES(?,0,'0102')").run(version);
  const data=await request(path,"",undefined,{...headers,Accept:"application/octet-stream"});
  assert.deepEqual([...new Uint8Array(await data.arrayBuffer())],[1,2]);
  const ack=hash=>request(path,"","",{...headers,Origin:undefined,"X-Verified-Archive":hash});
  assert.equal((await ack(version)).status,404);
  const {pickup}=await import("./pickup.js");
  const receipt=hash=>pickup(new Request("https://example.org",{method:"POST",headers:{...headers,"X-Verified-Archive":hash}}),env);
  const poll=()=>pickup(new Request("https://example.org",{headers:{...headers,"X-Momentum-Client":"mail-v2"}}),env);
  const t=Math.floor(Date.now()/1000);
  db.prepare("INSERT INTO service_health VALUES('scheduler',?,'ok')").run(t);
  db.prepare("INSERT INTO service_health VALUES('rule/errors',?,'on')").run(t);
  db.prepare("INSERT INTO service_health VALUES('rule-snapshot',?,?)").run(t,JSON.stringify({
    errors:{value:"3 failures in 30 min"},other:{value:"never disclose"}}));
  const report=await (await poll()).json();
  assert.deepEqual(report.observed,{errors:"3 failures in 30 min"});
  assert.deepEqual(report.times,{errors:t});
  const {dashboard}=await import("./monitor.js");
  assert.match(await dashboard(env,t+5,"alerts"),/Last poll/);
  assert.match(await dashboard(env,t+2200,"alerts"),/Overdue/);
  assert.equal((await receipt("wrong")).status,404);
  assert.equal((await receipt(version)).status,204);
  assert.equal(db.prepare("SELECT status FROM service_health WHERE name='drive'").get().status,"ok");
});

test("private Google trigger verifies a copy, rotates only tagged snapshots and sends health changes", async()=>{
  const {readFileSync}=await import("node:fs");
  const {runInNewContext}=await import("node:vm");
  const {createHash}=await import("node:crypto");
  const data=Buffer.from("sealed fixture"), version=createHash("sha256").update(data).digest("hex");
  const sent=[],trash=[],props={token:"x",folder:"test"};
  const info={version,latest:Date.now()/1000,active:[]};
  let receipts=0,down=false;
  const context={
    PropertiesService:{getScriptProperties:()=>({
      getProperty:k=>props[k],setProperties:v=>Object.assign(props,v),
      setProperty:(k,v)=>props[k]=v,deleteProperty:k=>delete props[k]})},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
    Session:{getEffectiveUser:()=>({getEmail:()=>"test@example.org"})},
    MailApp:{sendEmail:(to,subject,text)=>sent.push(text)},
    ScriptApp:{getOAuthToken:()=>"google-test"},
    Utilities:{DigestAlgorithm:{SHA_256:1},computeDigest:(_,bytes)=>[...createHash("sha256").update(bytes).digest()]},
    Drive:{Files:{get:()=>({}),create:()=>({id:"new"}),
      list:()=>({files:[1,2,3].map(i=>({id:i,name:"cloud-"+String(i).repeat(64)+".mmc"}))}),
      update:(_,id)=>trash.push(id)}},
    UrlFetchApp:{fetch:(url,opts)=>{
      if (down) throw Error();
      if(url.startsWith("https://www.googleapis.com/")){
        assert.equal(opts.headers.Authorization,"Bearer google-test");
        return {getContent:()=>data};
      }
      assert.equal(opts.headers.Authorization,"Bearer x");
      if(opts.method==="post") receipts++;
      return {getResponseCode:()=>200,getContentText:()=>JSON.stringify(info),getBlob:()=>({getBytes:()=>data})};
    }}
  };
  const check=runInNewContext(readFileSync(new URL("../ops/google/Code.gs",import.meta.url),"utf8")+"\ncheck",context);
  check(); check();
  assert.deepEqual(trash,[3]);
  assert.equal(receipts,1);
  assert.equal(sent.length,0);
  info.active=["errors"];check();check();
  assert.equal(sent.length,1);
  down=true;check();check();
  assert.equal(sent.length,2);
  assert.match(sent[1],/Still open: Service failures/);
  down=false;info.active=[];check();
  assert.match(sent[2],/resolved/i);
  info.active=["errors","slow"];check();
  info.active=["slow"];check();
  assert.match(sent[4],/Resolved · Service failures/);
  assert.match(sent[4],/Still open: Slow AI replies/);
  info.latest=0;info.active=[];check();check();
  assert.equal(sent.length,6);
  assert.match(sent[5],/Monitoring overdue/);
  assert.match(sent[5],/Still open: Slow AI replies/);
  info.latest=Date.now()/1000;
  context.MailApp.sendEmail=()=>{throw Error("quota")};
  assert.throws(check,/quota/);
  context.MailApp.sendEmail=(to,subject,text,opts)=>{
    assert.equal(to,"test@example.org");
    assert.match(subject,/Resolved/);
    assert.match(opts.htmlBody,/Open monitoring/);
    sent.push(text);
  };
  check();check();
  assert.equal(sent.length,7);
});

test("admin tab isolation, direct navigation, pagination and action return targets",async()=>{
  const {env,request,login,db}=harness();
  env.ADMIN_SUBJECT=await digest("synthetic:owner");
  const owner=await login("owner"), member=await login("other");
  const page=tab=>request("/beta/admin?tab="+tab,owner);
  for(const tab of ["monitoring","users","ai","alerts"])
    assert.equal((await request("/beta/admin?tab="+tab,member)).status,403);
  assert.equal((await page("constructor")).status,404);
  let gpuReads=0;
  env.GPU={idFromName:n=>n,get:()=>({fetch:async()=>{gpuReads++;return Response.json({connected:false});}})};
  env.RELAY_TOKEN="test";
  for(let i=0;i<28;i++)db.prepare("INSERT INTO accounts(subject,code,created) VALUES(?,?,?)")
    .run("test"+i,"M"+String(i).padStart(11,"0"),1);
  const users=await (await page("users")).text();
  assert.match(users,/Next page/);
  assert.match(users,/Page 1 of 3/);
  assert.doesNotMatch(await (await page("users&page=2")).text(),/Next page/);
  assert.match(await (await page("users&page=2")).text(),/Previous page/);
  assert.match(await (await page("alerts")).text(),/Alert history/);
  assert.equal(gpuReads,0);
  const ai=await (await page("ai")).text();
  assert.match(ai,/GPU fallback/);
  assert.equal(gpuReads,1);
  for(const html of [ai,await (await page("alerts")).text(),await (await page("monitoring")).text()])
    assert.doesNotMatch(html,/Account code|Disable access/);
  assert.equal((await request("/beta/admin",owner,"op=gpuOn")).headers.get("Location"),"/beta/admin?tab=ai");
  const change=await request("/beta/admin?tab=users&page=2",owner,"op=disable&code=M00000000027&confirm=M00000000027");
  assert.equal(change.headers.get("Location"),"/beta/admin?tab=users&page=2");
});

test("shared relay requires admin policy, current opt-in, provider failure and a live session",async()=>{
  const {GpuRelay}=await import("./relay.js");
  const {env,login,request,db}=harness();
  const owner=await login("owner"), user=await login("guest");
  env.ADMIN_SUBJECT=await digest("synthetic:owner");
  env.RELAY_TOKEN="mock";
  const data=new Map(), jobs=[], client={
    readyState:1,
    send(raw){
      const msg=JSON.parse(raw);
      if(!msg.messages) return;
      jobs.push(msg);
      if(!hold) queueMicrotask(()=>host.webSocketMessage(client,JSON.stringify({id:msg.id,answer:"example"})));
      else scheduled();
    }
  };
  let hold=false,scheduled,starting;
  const host=new GpuRelay({storage:{get:key=>data.get(key),put:(key,v)=>{
    if(typeof key==="string")data.set(key,v);
    else Object.entries(key).forEach(([k,val])=>data.set(k,val));
  }},blockConcurrencyWhile:fn=>starting=fn(),getWebSockets:()=>[client]},env);
  await starting;
  env.GPU={idFromName:()=>0,get:()=>({fetch:(url,opts)=>host.fetch(new Request(url,opts))})};
  const code=db.prepare("SELECT code FROM accounts WHERE subject<>?").get(env.ADMIN_SUBJECT).code;
  const ask=(choice="member-v1")=>request("/beta/ask",user,"question=private",{
    Accept:"application/json","X-Momentum-Account":code,"X-Momentum-Fallback":choice});
  const set=op=>request("/beta/admin",owner,"op="+op);
  assert.equal((await request("/beta/admin",user,"op=gpuShare")).status,403);
  assert.equal((await set("gpuShare")).status,303);
  assert.equal((await ask()).status,200);
  assert.equal(jobs.length,0);
  env.AI.run=async()=>{throw Error()};
  assert.equal((await ask("only")).status,403);
  assert.equal((await ask("")).status,503);
  assert.equal((await ask("allow")).status,503);
  const answer=await ask();
  assert.equal(answer.headers.has("X-Momentum-Provider"),false);
  assert.equal((await answer.json()).reply,"example");
  assert.equal(jobs.length,1);
  hold=true;
  const ready=new Promise(resolve=>scheduled=resolve);
  const running=ask();
  await ready;
  await set("gpuOn");
  assert.equal((await running).status,503);
  assert.equal((await ask()).status,503);
  await set("gpuOff");
  assert.equal((await ask()).status,503);
  assert.equal(jobs.length,2);
  assert.equal(data.get("shared"),false);
});

test("service history switches windows, limits event data, and alerts on offline GPU",async()=>{
  const {env,db}=harness();
  const {record,sample,dashboard,markHost}=await import("./monitor.js");
  const t=1800000000;
  let connected=false;
  env.RELAY_TOKEN="mock";
  env.GPU={idFromName:()=>0,get:()=>({fetch:async()=>Response.json({enabled:true,connected})})};
  const html=hours=>dashboard(env,t,"monitoring",new URLSearchParams({hours}));
  await record(env.DB,"/beta/ask",new Response("private"),345,t-120000);
  assert.doesNotMatch(await html("24"),/345 ms/);
  assert.match(await html("48"),/345 ms/);
  assert.doesNotMatch(await html("48"),/private/);
  for(let i=0;i<3;i++) await record(env.DB,"/beta/ask",markHost(new Response(null,{status:503}),false,48),55,t-10);
  await sample(env,t);
  await sample(env,t+900);
  assert.match(await dashboard(env,t+900,"alerts"),/host unavailable for two checks/);
  const state=key=>db.prepare("SELECT status FROM service_health WHERE name=?").get("rule/"+key).status;
  assert.equal(state("host"),"on");
  assert.equal(state("failover"),"on");
  connected=true;
  await sample(env,t+1800);
  assert.equal(state("host"),"off");
  assert.equal(state("failover"),"on");
  await record(env.DB,"/beta/ask",markHost(new Response("ok"),true,32),46,t+1810);
  await sample(env,t+2700);
  assert.equal(state("failover"),"off");
  await sample(env,t+172801);
  assert.equal(db.prepare("SELECT count(*) n FROM service_log WHERE time<=?").get(t).n,0);
});

test("Teams uses one card layout for all triggers, recoveries and admin tests", async()=>{
  const {env}=harness();
  const {rules,deliver}=await import("./monitor.js");
  env.TEAMS_WEBHOOK="https://example.environment.api.powerplatform.com/test";
  const t=1800000000;
  const check=async incident=>{
    let card;
    await deliver(env,"teams",async(_,opts)=>{
      card=JSON.parse(opts.body).attachments[0].content;
      return new Response(null,{status:202});
    },incident);
    const section=card.body[1];
    assert.equal(section.type,"Container");
    assert.deepEqual(section.items[1].facts.map(x=>x.title),[section.items[0].text.startsWith("Resolved")?"Cleared":"Detected","Latest check","Rule"]);
    assert.equal(section.items[2].text,"Next step");
    const link=new URL(card.actions[0].url);
    assert.equal(link.origin,env.ORIGIN);
    assert.equal(link.searchParams.get("tab"),"monitoring");
    assert.equal(link.hash,"#logs");
    return link;
  };
  await check();
  for(const kind of Object.keys(rules)) for(const active of [1,0]){
    const link=await check({changes:[{kind,active,time:t}],t});
    assert.equal(link.searchParams.get("at"),String(t));
    assert.match(link.searchParams.get("filter"),/^(AI|GPU|Access|Issues|Backup|Drive)$/);
  }
});
test("incident logs restrict time and accept only known diagnostic codes",async()=>{
  const {env}=harness();
  const {record,dashboard,explain}=await import("./monitor.js");
  const t=1800000000;
  const params=new URLSearchParams({at:t,hours:48,filter:"Issues"});
  await record(env.DB,"/beta/ask",explain(new Response(null,{status:503}),"MODEL"),123,t-10);
  await record(env.DB,"/beta/ask",new Response(null,{status:503}),345,t-4000);
  for (const code of ["G2","secret-test"]) await record(env.DB,"/beta/callback",
    new Response(null,{status:302,headers:{Location:"/beta?retry="+code}}),9,t);
  const html=await dashboard(env,t,"monitoring",params);
  assert.match(html,/MODEL · AI response unavailable/);
  assert.match(html,/G2 · Check Google client/);
  assert.doesNotMatch(html,/secret-test|345 ms/);
  assert.match(await dashboard(env,t+172801,"monitoring",params),/Incident window unavailable/);
});

test("large directories bound searches and alert history retains older pages", async()=>{
  const {env,request,login,db}=harness();
  env.ADMIN_SUBJECT=await digest("synthetic:owner");
  const owner=await login("owner");
  for(let i=0;i<110;i++) db.prepare("INSERT INTO accounts(subject,code,created) VALUES(?,?,?)")
    .run("person"+i,"M"+String(i).padStart(11,"0"),i);
  const search=async(q,block=0)=>(await request("/beta/admin?tab=users",owner,
    new URLSearchParams({op:"search",q,block}).toString())).text();
  assert.match(await search("M00000000000"),/Search next group/);
  assert.match(await search("M00000000000",1),/1 match</);
  assert.match(await search("M000000000"),/Next page/);
  assert.match(await search("absent"),/No matching members/);
  const now=Math.floor(Date.now()/1000);
  for(let i=0;i<15;i++) db.prepare("INSERT INTO service_events(time,kind,active,email,teams) VALUES(?,?,?,?,?)")
    .run(now-i,"backup",i%2,"off","sent");
  const alerts=async page=>(await request("/beta/admin?tab=alerts&page="+page,owner)).text();
  assert.equal(((await alerts(0)).match(/View incident log/g)||[]).length,12);
  assert.equal(((await alerts(1)).match(/View incident log/g)||[]).length,3);
});

test("rule readings match scheduled decisions and distinguish silence from health",async()=>{
  const {env,db}=harness();
  const {sample,dashboard,record}=await import("./monitor.js");
  const t=1800000000;
  const board=at=>dashboard(env,at,"alerts");
  const row=(html,key)=>html.split('data-rule="'+key+'"')[1].split("</details>")[0];
  assert.match(await board(t),/Awaiting readings/);
  db.prepare("INSERT INTO service_health VALUES('backup',?,'ok')").run(t-3600);
  let connected=false;
  env.RELAY_TOKEN="fixture";
  env.GPU={idFromName:()=>0,get:()=>({fetch:async()=>Response.json({enabled:true,connected})})};
  await sample(env,t);
  let page=await board(t);
  assert.match(row(page,"errors"),/No traffic/);
  assert.match(row(page,"host"),/Pending/);
  assert.match(row(page,"drive"),/Disabled/);
  assert.match(row(page,"backup"),/Verified 1h 0m ago/);
  for(let i=0;i<5;i++) await record(env.DB,"/denied",new Response(null,{status:403}),1,t+i);
  assert.match(row(await board(t+300),"security"),/0 sampled denials/);
  await sample(env,t+900);
  page=await board(t+900);
  assert.match(row(page,"security"),/5 sampled denials.*Firing/s);
  assert.match(row(page,"host"),/Firing/);
  assert.match(row(await board(t+3100),"host"),/Last firing/);
  assert.match(row(await board(t+3100),"backup"),/Overdue/);
  connected=true;
  await sample(env,t+3600);
  assert.match(row(await board(t+3600),"host"),/Connected.*Healthy/s);
  assert.match(row(await board(t+3600),"security"),/Last cleared/);
  assert.equal(db.prepare("SELECT count(*) n FROM service_health WHERE name='rule-snapshot'").get().n,1);
});

test("thresholds fire at the configured boundaries",async()=>{
  const {evaluateRules}=await import("./alert-rules.js");
  const input={t:1800000000,paired:true,hostMode:"off",health:[],
    recent:{errors:2,slow:2,limited:4,denied:4,busy:599999,ai:5,traffic:8},
    gpu:{failed:2,requests:5},used:199};
  input.health=["backup","drive"].map(name=>({name,status:"ok",checked:input.t-129600}));
  const before=evaluateRules(input);
  assert.equal(before.host.state,"Disabled");
  assert.equal(Object.values(before).filter(x=>x.state==="Healthy").length,9);
  input.t++;
  input.gpu.failed++;
  input.used++;
  for (const key of ["errors","slow","limited","denied","busy"]) input.recent[key]++;
  const after=evaluateRules(input);
  assert.equal(Object.values(after).filter(x=>x.state==="Firing").length,9);
  assert.match(after.quota.value,/200 of 250/);
});

test("GPU cancel, suspended host, late replies and rotated credentials",async t=>{
  const {GpuRelay}=await import("./relay.js");
  const saved=new Map();
  const messages=[];
  const socket={readyState:1,send:raw=>messages.push(JSON.parse(raw)),close(){this.readyState=3}};
  let ready;
  const ctx={
    blockConcurrencyWhile:f=>ready=f(),
    getWebSockets:tag=>tag==="host:active"?[socket]:[],
    storage:{get:k=>saved.get(k),put:(key,value)=>{
      if(typeof key==="string")saved.set(key,value);
      else for(const [k,v] of Object.entries(key))saved.set(k,v);
    }}
  };
  const relay=new GpuRelay(ctx,{RELAY_PUBLIC_KEY:"active"});
  await ready;
  const call=(path,body)=>relay.fetch(new Request("https://internal/"+path,
    body?{method:"POST",body:JSON.stringify(body)}:{}));
  const job=async()=>{await new Promise(resolve=>setImmediate(resolve));assert(relay.pending);return relay.pending.id};
  await call("share");
  const pending=call("member",["private marker"]);
  const first=await job();
  assert.equal((await call("ask",["busy"])).status,503);
  await call("disable");
  assert.equal((await pending).status,503);
  assert(messages.some(x=>x.cancel===first));
  assert.equal((await call("member",["blocked"])).status,403);
  assert.equal((await call("ask",["blocked"])).status,503);
  await call("enable");
  const second=call("ask",["second"]);
  const id=await job();
  relay.webSocketMessage(socket,JSON.stringify({id:first,answer:"stale"}));
  assert.equal(relay.pending.id,id);
  relay.webSocketClose(socket);
  assert.equal((await second).status,503);
  assert.equal((await call("ask",["offline"])).status,503);
  socket.readyState=1;
  t.mock.timers.enable({apis:["setTimeout"]});
  const sleeping=call("ask",["waiting"]);
  const stalled=await job();
  t.mock.timers.tick(60000);
  assert.equal((await sleeping).status,503);
  assert(messages.some(x=>x.cancel===stalled));
  assert.equal(relay.pending,null);
  const rotated=new GpuRelay(ctx,{RELAY_PUBLIC_KEY:"replacement"});
  await ready;
  assert.equal((await (await rotated.fetch(new Request("https://internal/status"))).json()).connected,false);
  assert.equal(JSON.stringify([...saved]).includes("private marker"),false);
});

test("support threads stay encrypted, account-bound, versioned and outside diary listings", async()=>{
  const {env,db,login,request}=harness();
  env.DATA_KEY=Buffer.alloc(32,5).toString("base64");
  env.ADMIN_SUBJECT=await digest("synthetic:owner");
  const sid=await login("member"), other=await login("other"), admin=await login("owner");
  const {code}=db.prepare("SELECT code FROM accounts WHERE subject=?").get(await digest("synthetic:member"));
  const post=(session,data,path="/beta/support")=>request(path,session,JSON.stringify(data),
    {"Content-Type":"application/json","X-Momentum-Account":code});
  const send={op:"send",topic:"Privacy",message:"private <test>"};
  const inbox="/beta/admin?tab=support";
  assert.equal((await post(other,send)).status,401);
  assert.equal((await post(sid,{...send,message:"x".repeat(1001)})).status,400);
  const saved=await post(sid,send);
  assert.equal(saved.status,201);
  const {ticket}=await saved.json();
  assert.equal((await post(sid,send)).status,409);
  assert.equal(Buffer.from(db.prepare("SELECT data FROM records WHERE slot='support'").get().data).includes("private"),false);
  assert.equal((await request(inbox,other)).status,403);
  assert.match(await (await request(inbox,admin)).text(),/private &lt;test&gt;/);
  const diary=await post(sid,{kind:"diary",day:"2026-12-30"},"/beta/store");
  assert.deepEqual((await diary.json()).days,[]);
  const reply=()=>request(inbox,admin,new URLSearchParams({code,op:"reply",answer:"Received",version:ticket.version}).toString());
  assert.equal((await reply()).status,303);
  assert.equal((await reply()).status,409);
  const read=async()=> (await (await post(sid,{op:"read"})).json()).ticket;
  assert.equal((await read()).answer,"Received");
  db.prepare("UPDATE records SET revision=1 WHERE slot='support'").run();
  assert.equal(await read(),null);
});

test("legal pages are public without a Google session and set no cookies",async()=>{
  const {request}=harness();
  const signIn=page(false,true);
  for(const path of ["/terms","/privacy"]){
    assert(signIn.includes('href="'+path+'"'));
    const response=await request(path,"");
    assert.equal(response.status,200);
    assert.equal(response.headers.get("set-cookie"),null);
    const html=await response.text();
    assert(html.includes(termsDate));
    assert(!html.includes("<script"));
    if(path==="/privacy") {
      for(const phrase of ["Google sign-in","Drive files","Cloud only","30 days","Contact us","outside your country"])
        assert(html.includes(phrase));
    } else for(const [heading] of termsSections(true)) assert(html.includes(heading));
    assert.equal((await request(path,"test","")).status,405);
  }
});

test("only an explicit, current registration creates a new account and terms receipt",async()=>{
  const {start,request,db,env}=harness();
  const signup="/beta/signup";
  async function google(name){
    const flow=await start();
    return request(flow.path+name,flow.cookie);
  }
  async function registration(name){
    const result=await google(name);
    assert.equal(result.headers.get("location"),signup);
    const cookie=result.headers.get("set-cookie").split(";")[0];
    const html=await (await request(signup,cookie)).text();
    for(const [heading] of termsSections(true)) assert(html.includes(heading));
    assert.match(html,/I’m 18 or older/);
    assert.match(html,/type="checkbox" name="agree" value="yes" required/);
    return {cookie,body:"registration="+html.match(/name="registration" value="([^"]+)"/)[1]};
  }
  const a=await registration("new"),b=await registration("cancel");
  assert.equal((await request(signup,a.cookie,a.body)).status,400);
  assert.equal((await request(signup,a.cookie,a.body+"&agree=yes&agree=no")).status,400);
  assert.equal((await request(signup,b.cookie,a.body+"&agree=yes")).headers.get("location"),signup);
  assert.equal((await request(signup,b.cookie,b.body+"&action=cancel")).headers.get("location"),"/beta");
  const submit=r=>request(signup,r.cookie,r.body+"&agree=yes");
  assert.match((await submit(b)).headers.get("location"),/expired/);
  db.exec("UPDATE flows SET expires=0");
  assert.match((await submit(a)).headers.get("location"),/expired/);
  for (const table of ["accounts","records","sessions"])
    assert.equal(db.prepare("SELECT count(*) AS n FROM "+table).get().n,0);
  const approved=await registration("new");
  assert.equal((await submit(approved)).headers.get("location"),"/");
  assert.match((await submit(approved)).headers.get("location"),/expired/);
  const {open,dataKey}=await import("./storage.js");
  const receipt=db.prepare("SELECT account,data FROM records WHERE slot='terms'").get();
  const record=JSON.parse(await open(await dataKey(env),receipt.account+"/terms",receipt));
  assert.equal(record.accepted,db.prepare("SELECT created FROM accounts").get().created);
  assert.ok(record.version);
  assert.equal((await google("new")).headers.get("location"),"/");
  assert.equal(db.prepare("SELECT count(*) n FROM records WHERE slot='terms'").get().n,1);
});

test("signed-out Help keeps replies separate and expires unverified requests",async()=>{
  const {request,env,db,worker,login}=harness();
  env.ADMIN_SUBJECT=await digest("synthetic:owner");
  const path="/beta/help",admin="/beta/admin?tab=support&visitors=1";
  const body=new URLSearchParams({op:"send",topic:"Guardian question",message:"private <visitor>"}).toString();
  assert.match(await (await request("/beta")).text(),/href="\/beta\/help"/);
  assert.equal((await request(path,"",body,{Origin:"https://example.org"})).status,403);
  const result=await request(path,"",body);
  assert.equal(result.status,201);
  const code=(await result.text()).match(/<code>([\w-]{43})<\/code>/)[1];
  const row=db.prepare("SELECT id,data FROM visitor_help").get();
  assert.notEqual(row.id,code);
  assert(!Buffer.from(row.data).includes("private"));
  assert.equal(db.prepare("SELECT count(*) n FROM accounts").get().n,0);
  const read=secret=>request(path,"","op=read&ticket="+secret);
  assert.equal((await read(row.id)).status,404);
  assert.match(await (await read(code)).text(),/Waiting/);
  const member=await login("member"),owner=await login("owner");
  assert.equal((await request(admin,member)).status,403);
  const html=await (await request(admin,owner)).text();
  assert.match(html,/private &lt;visitor&gt;/);
  assert(!html.includes(code));
  const reply=id=>request(admin,id,new URLSearchParams({op:"visitor",id:row.id,answer:"Check <settings>"}).toString());
  assert.equal((await reply(member)).status,403);
  assert.equal((await reply(owner)).status,303);
  assert.equal((await reply(owner)).status,409);
  assert.match(await (await read(code)).text(),/Check &lt;settings&gt;/);
  db.exec("UPDATE visitor_help SET expires=0");
  assert.equal((await read(code)).status,404);
  await worker.scheduled({},env);
  assert.equal(db.prepare("SELECT count(*) n FROM visitor_help").get().n,0);
});

test("Sign up binds the displayed terms to one Google login and reuses existing accounts",async()=>{
  const {db,request}=harness();
  assert.match(await (await request("/beta")).text(),/href="\/beta\/join">Sign up</);
  const html=await (await request("/beta/join")).text();
  assert.match(html,/href="\/beta">← Back to sign in/);
  assert.match(html,/I’m 18 or older/);
  assert.match(html,/at least 18 to use Momentum Cloud/);
  assert.doesNotMatch(termsSections(false).flat().join(" "),/at least 18/);
  const version=html.match(/name="termsVersion" value="([^"]+)"/)[1];
  assert.equal((await request("/beta/login","","termsVersion="+version)).status,400);
  assert.equal((await request("/beta/login","","termsVersion=old&agree=yes")).status,400);
  for(let n=0;n<2;n++){
    const start=await request("/beta/login","","termsVersion="+version+"&agree=yes");
    const cookie=start.headers.get("set-cookie").split(";")[0];
    const state=new URL(start.headers.get("location")).searchParams.get("state");
    const finish=()=>request("/beta/callback?code=visitor&state="+state,cookie);
    assert.equal((await finish()).headers.get("location"),"/");
    assert.match((await finish()).headers.get("location"),/retry/);
    assert.equal(db.prepare("SELECT count(*) n FROM accounts").get().n,1);
    assert.equal(db.prepare("SELECT count(*) n FROM records WHERE slot='terms'").get().n,1);
  }
});

test("cancelled and stale sign-in flows stay visible without triggering service alarms", async()=>{
  const {record}=await import("./monitor.js");
  const {env,db}=harness();
  for(const code of ["G1","1","G4","C1"])
    await record(env.DB,"/beta/callback",new Response(null,{status:303,headers:{Location:"/beta?retry="+code}}),40);
  assert.deepEqual(db.prepare("SELECT outcome FROM service_log ORDER BY id").all().map(r=>r.outcome),
    ["Cancelled","Incomplete","Failed","Failed"]);
  assert.equal(db.prepare("SELECT sum(errors) errors FROM service_metrics").get().errors,2);
});
