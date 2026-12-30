import {checkRoutine,checkRest} from "./routine.mjs";
import {checkJournal} from "./journal.mjs";
// All requests are intercepted, including identity and AI calls.
import {chromium} from "playwright-core";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {harness,origin} from "../cloud/fixtures.js";
import {digest} from "../cloud/google.js";

const {db,env,login,worker,start,finish} = harness(async (_, id, verifier, nonce, hints, contact) => {
  if (id.startsWith("member")) contact.email=id+"@example.org";
  if (id === "owner") Object.assign(hints, {firstName:"Sam", lastName:"Roy"});
  return digest("synthetic:" + id);
});
env.GPU = {};
env.RELAY_TOKEN = "fixture";
env.DATA_KEY = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64");
env.ADMIN_SUBJECT = await digest("synthetic:owner");
env.ASSETS = {fetch:async req=>{
  const path=new URL(req.url).pathname;
  const file=path==="/"?"index.html":path.slice(1);
  const mime={html:"text/html",css:"text/css",js:"text/javascript",woff2:"font/woff2",svg:"image/svg+xml"};
  return new Response(await readFile("cloud-build/"+file),
    {headers:{"Content-Type":mime[file.split(".").at(-1)] || "application/octet-stream"}});
}};
async function ownerLogin() {
  const flow = await start();
  const signed = await finish(await worker.fetch(new Request(origin + flow.path + "owner", {headers:{cookie:flow.cookie}}), env));
  return signed.headers.getSetCookie().slice(1).map(c=>c.split(";")[0]).join("; ");
}
let cookie = await ownerLogin();
const b=await chromium.launch({channel:"chrome"});
try{
  const p=await b.newPage({viewport:{width:360,height:740},serviceWorkers:"block"});
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(6000);
  await p.route("**/*",async route=>{
    const r=route.request();
    if(new URL(r.url()).origin!==origin) return route.abort();
    const req=new Request(r.url(),{method:r.method(),headers:{...r.headers(),origin,cookie},
      body:r.postDataBuffer()??undefined});
    let res=await worker.fetch(req,env);
    // Keep the post-reply redirect inside the local Worker harness.
    if (res.status===303 && res.headers.get("location")==="/beta/admin?tab=support")
      res=await worker.fetch(new Request(origin+"/beta/admin?tab=support",{headers:{cookie}}),env);
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  const ownerCookie=cookie;
  cookie="";
  for(const [width,height] of [[320,568],[390,740],[740,360],[1280,800]]){
    await p.setViewportSize({width,height});
    await p.goto(origin+"/beta");
    await p.locator("a.join").click();
    await p.waitForSelector("[name=agree]");
    assert.equal(await p.locator("[name=agree]").isChecked(),false);
    assert(await p.evaluate(()=>{
      const back=document.querySelector(".cancel").getBoundingClientRect();
      const title=document.querySelector("h1").getBoundingClientRect();
      const submit=document.querySelector("button[type=submit]").getBoundingClientRect();
      return (back.right<=title.left || back.bottom<=title.top) && back.top>=0 &&
        submit.bottom<=innerHeight+1 && document.documentElement.scrollWidth<=innerWidth+1;
    }), "Join controls fit at "+width);
    await p.locator(".cancel").click();
    await p.waitForSelector("a.join");
    assert.equal(p.url(),origin+"/beta");
  }
  cookie=ownerCookie;
  const flow=await start();
  const pending=await worker.fetch(new Request(origin+flow.path+"signup-test",{headers:{cookie:flow.cookie}}),env);
  const pendingCookie=pending.headers.get("set-cookie").split(";")[0];
  const html=await (await worker.fetch(new Request(origin+"/beta/signup",{headers:{cookie:pendingCookie}}),env)).text();
  for (const [width,height] of [[320,568],[390,740],[740,360],[1280,800]]) {
    await p.setViewportSize({width,height});
    await p.setContent(html);
    assert(await p.evaluate(()=>{
      const panel=document.querySelector("article");
      panel.scrollTop=panel.scrollHeight;
      return panel.scrollTop>0 && document.querySelector(".cancel").getBoundingClientRect().top>=0 &&
        document.querySelector("button[type=submit]").getBoundingClientRect().bottom<=innerHeight+1;
    }), "Terms should scroll independently at "+width);
    const agreement=p.locator("[name=agree]");
    assert.equal(await agreement.isChecked(),false);
    assert.equal(await p.evaluate(()=>document.querySelector("[name=agree]").form.checkValidity()),false);
    await agreement.check();
    assert(await p.evaluate(()=>document.querySelector("[name=agree]").form.checkValidity() && document.documentElement.scrollWidth<=innerWidth+1));
  }
  await p.setViewportSize({width:360,height:740});
  await p.goto(origin);
  const setup=async(edit=false)=>{
    await p.click("#tabOnly");
    if (cookie.includes("; ")) {
      assert.equal(await p.inputValue('#customProfile [name="firstName"]'), "Sam");
      assert.equal(await p.inputValue('#customProfile [name="lastName"]'), "Roy");
      cookie = cookie.split("; ")[0];
    }
    if (edit) {
      await p.fill('#customProfile [name="firstName"]', "Sunny");
      await p.click("#preferencesForm footer .primary");
    } else await p.click("#customProfile [data-cancel].secondary");
    await p.click("#privacySkip");
  };
  await setup();
  await p.fill("#note","temporary");
  await p.click("#noteForm button");
  await p.reload();
  await setup(true);
  assert.equal(await p.inputValue("#note"),"");
  await p.fill("#note","private workout");
  await p.click("#noteForm button");
  await p.waitForFunction(()=>document.querySelector("#noteStatus")?.textContent==="Saved in this tab");
  p.once("dialog",d=>d.accept());
  await p.click("#enableCloud");
  await p.waitForFunction(()=>document.querySelector("#cloudNotice").hidden);
  cookie = await ownerLogin();
  await p.reload();
  assert.equal(await p.inputValue("#note"),"private workout");
  await p.click("#userButton");
  await p.click('#userMenu [data-view="settings"]');
  await p.click("#customize");
  assert.equal(await p.inputValue('#customProfile [name="firstName"]'), "Sunny");
  await p.click("#customProfile [data-cancel].secondary");
  await p.reload();
  assert(await p.locator("#adminTab").isVisible());
  async function exportFitness() {
    const [file]=await Promise.all([p.waitForEvent("download"),p.click('[data-act="export"]')]);
    const text=await readFile(await file.path(),"utf8");
    await file.delete();
    assert.doesNotMatch(text,/Today I wrote|Final draft|Unsent draft/);
    return text;
  }
  async function checkAccount(admin) {
    await p.click("#userButton");
    if (!admin) {
      await p.click('#userMenu [data-view="settings"]');
      await p.waitForSelector("#customize");
      assert.doesNotMatch(await p.innerText("body"), /Gemma|GPU|Workers AI|Ollama/i);
      await p.click("#userButton");
    }
    await p.click("#profileButton");
    await p.waitForSelector("#accountPanel[open]");
    assert.equal(await p.locator("#accountPanel input").count(),0);
    assert.doesNotMatch(await p.innerText("#accountPanel"),/GPU|fallback/i);
    await p.click("#accountPanel .close");
    assert.equal(await p.locator("#adminRouting").count(),admin ? 1 : 0);
  }
  await checkRoutine(p);
  await checkAccount(true);
  await p.evaluate(()=>document.querySelector("#aboutShortcut").click());
  await p.click("[data-contact]");
  await p.fill("#supportPanel textarea","Support <test>");
  await p.click("#supportPanel form button");
  await p.waitForSelector("#supportPanel strong");
  assert.match(await p.innerText("#supportPanel"),/Support <test>/);
  await p.click("#supportPanel .close");
  await p.click(".nav[data-view=today]");
  for(let i=0;i<50;i++) await login("member"+String(i).padStart(2,"0"));
  db.prepare("UPDATE accounts SET disabled=1 WHERE subject=?").run(await digest("synthetic:member49"));
  env.GPU={idFromName:n=>n,get:()=>({fetch:async()=>Response.json({
    enabled:true,shared:true,connected:true,stats:{ok:12,failed:1,ms:5400,vram:2010,load:70}
  })})};
  const {sample,record}=await import("../cloud/monitor.js");
  const checked=Math.floor(Date.now()/900000)*900;
  db.prepare("INSERT INTO service_health VALUES('backup',?,'ok')").run(checked-3600);
  for(let i=0;i<3;i++) await record(env.DB,"/beta/ask",new Response(null,{status:503}),350,checked-10);
  await sample(env,checked);
  await p.goto(origin+"/beta/admin");
  await p.waitForSelector(".monitor");
  for (const width of [320,390,1280]) {
    await p.setViewportSize({width,height:740});
    await p.emulateMedia({colorScheme:width===320?"light":"dark"});
    for (const [tab,title] of Object.entries({monitoring:"Service health",support:"Support",users:"User management",ai:"AI usage today",alerts:"Alert rules"})) {
      await p.click('nav a[href$="tab='+tab+'"]');
      await p.waitForSelector('nav [aria-current="page"][href$="tab='+tab+'"]');
      assert.equal(await p.locator("main h2").first().innerText(),title);
      if(width===390){
        await p.evaluate(()=>document.documentElement.style.fontSize="200%");
        assert(await p.locator("nav a").evaluateAll(nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)),tab);
        await p.evaluate(()=>document.documentElement.style.fontSize="");
      }
      assert.deepEqual(await p.locator("nav a").evaluateAll(links=>links.map(a=>new URL(a.href).searchParams.get("tab"))),
        ["monitoring","alerts","ai","support","users"]);
      if(tab==="monitoring"){
        await p.click('.period a[href*="hours=48"]');
        await p.waitForSelector('#logs');
        assert.match(await p.innerText("#logs"),/48h/);
      }
      if(tab==="ai") assert(await p.locator('input[value="gpuShare"]').isChecked());
      if (tab==="users") {
        assert.equal(await p.locator(".member").count(),10);
        await p.locator(".member > summary").first().click();
        assert(await p.locator(".member[open] code").first().isVisible());
      }
      if (tab==="alerts") {
        const rules=p.locator(".rule");
        assert.equal(await rules.count(),10);
        assert.equal(await rules.first().getAttribute("data-rule"),"errors");
        assert.equal(await rules.first().locator(".pill").innerText(),"Firing");
        assert.equal(await p.locator('[data-rule=drive] .pill').innerText(),"Disabled");
        assert.equal(await p.locator('[data-rule=backup] .pill').innerText(),"Healthy");
        assert(await rules.evaluateAll(items=>items.every(item=>item.scrollWidth<=item.clientWidth+1)));
        await rules.first().locator("summary").click();
        assert(await rules.first().locator("a[href*='filter=Issues']").isVisible());
        await rules.first().locator("summary").click();
      }
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if (process.env.ADMIN_SCREEN) await p.screenshot({path:process.env.ADMIN_SCREEN+width+tab+".png"});
      await p.evaluate(()=>scrollTo(0,document.body.scrollHeight));
      assert(await p.evaluate(()=>document.querySelector("nav").getBoundingClientRect().top>=0));
    }
    await p.goBack();
    await p.waitForSelector('nav [aria-current="page"][href$="tab=ai"]');
  }
  await p.goto(origin+"/beta/admin?tab=support");
  await p.click(".ticket summary");
  await p.fill(".ticket textarea","Received <reply>");
  await p.click(".ticket button");
  await p.waitForSelector(".ticket summary:has-text('Answered')");
  await p.goto(origin+"/beta/admin?tab=users");
  await p.getByText("Next page",{exact:true}).click();
  await p.waitForSelector(".pager");
  assert.match(await p.innerText(".directory"),/Page 2 of 5/);
  await p.fill(".findMember input","MEMBER49");
  await p.selectOption(".findMember select","disabled");
  await p.click(".findMember button");
  await p.waitForSelector(".member:only-of-type");
  assert.equal(await p.locator(".member").count(),1);
  assert.match(await p.innerText(".member"),/member49@example.org/);
  assert(!p.url().includes("MEMBER49"));
  await p.goto(origin);
  await p.waitForSelector("#note");
  await p.evaluate(()=>document.querySelector("#aboutShortcut").click());
  await p.click("[data-contact]");
  await p.waitForSelector("#supportPanel form");
  assert.match(await p.innerText("#supportPanel"),/Received <reply>/);
  await p.click("#supportPanel .close");
  await p.click(".nav[data-view=today]");
  await checkJournal(p);
  await checkRest(p);
  await p.click("#userButton");
  await p.click('#userMenu [data-view="settings"]');
  assert.match(await exportFitness(),/private workout/);
  cookie=await login("other");
  await p.reload();
  await setup();
  assert.equal(await p.inputValue("#note"),"");
  assert.equal(await p.locator("#adminTab").isVisible(),false);
  await checkAccount(false);
  assert.doesNotMatch(await exportFitness(),/private workout|Sunny/);
  let received;
  env.AI.run = async (_, {messages}) => {
    received = JSON.parse(messages[1].content);
    return {response:"Hello <b>friend</b>!"};
  };
  await p.click("#coachButton");
  assert.equal(await p.innerText("#chatSource"),"AI");
  await p.selectOption("#coachMode","chat");
  await p.fill("#prompt","Can you suggest a name for my cactus?");
  await p.click("#chatForm button");
  await p.waitForSelector("#backupTitle");
  await p.click('dialog[open] button[value="no"]');
  await p.waitForFunction(()=>document.querySelector("#chatLog")?.innerText.includes("Hello <b>friend</b>!"));
  assert.doesNotMatch(JSON.stringify(received),/private workout|Sunny|Today I wrote|Unsent draft/);
  assert.equal(received.question,"Can you suggest a name for my cactus?");
  assert.equal(await p.locator("#chatLog b").count(),0);
  await p.click("#chatTools");
  await p.click("#adminOptions button");
  await p.click('dialog[open] button[value="yes"]');
  await p.click("#coachOptions .close");
  await p.click("#coachPanel [data-close]");
  await p.click("#openDiary");
  await p.waitForSelector("#pageText:enabled");
  assert.equal(await p.inputValue("#pageText"),"");
  // Use the real Worker routes with an in-memory store and two synthetic sessions.
  p.once("dialog",d=>d.accept());
  await p.click("#enableCloud");
  await p.waitForFunction(()=>document.querySelector("#cloudNotice").hidden);
  const diaryWrite="**/beta/store";
  const draft="private interrupted draft";
  await p.route(diaryWrite,route=>route.abort("internetdisconnected"));
  await p.fill("#pageText",draft);
  await p.click("#pageSave");
  await p.waitForFunction(()=>document.querySelector("#pageStatus").innerText.includes("Unsaved"));
  assert.equal(await p.inputValue("#pageText"),draft);
  await p.unroute(diaryWrite);
  const expired=cookie;
  db.prepare("DELETE FROM sessions WHERE subject=?").run(await digest("synthetic:other"));
  await p.click("#pageSave");
  await p.waitForFunction(()=>document.querySelector("#pageStatus").innerText.includes("Sign in"));
  assert.equal(await p.inputValue("#pageText"),draft);
  cookie=await login("other");
  assert.notEqual(cookie,expired);
  await p.click("#pageSave");
  await p.waitForSelector("#pageEdit:visible");
  const alternate=await login("other");
  const member=db.prepare("SELECT code FROM accounts WHERE subject=?").get(await digest("synthetic:other"));
  const day=await p.locator("#diary input[type=date]").first().inputValue();
  const remote=async data=>{
    const body=JSON.stringify({kind:"diary",day,...data});
    const res=await worker.fetch(new Request(origin+"/beta/store",{method:"POST",body,
      headers:{origin,cookie:alternate,"Content-Type":"application/json","X-Momentum-Account":member.code,
        "Content-Length":String(Buffer.byteLength(body))}}),env);
    assert.equal(res.status,200);
    return res.json();
  };
  const original=await remote({});
  assert.equal(original.body,draft);
  await p.click("#pageEdit");
  await remote({op:"write",version:original.version,body:"changed on phone"});
  await p.fill("#pageText","unsaved on desktop");
  await p.click("#pageSave");
  await p.waitForSelector("#pageConflict:visible");
  assert.equal(await p.inputValue("#pageText"),"unsaved on desktop");
  assert.equal((await remote({})).body,"changed on phone");
  console.log("PASS: offline and expired session preserve drafts, second-device conflict preserves both edits");
  assert.deepEqual(errors,[]);
  console.log("PASS: tab-only reset, transfer to sync, reload, member isolation and admin visibility");
}finally{await b.close();db.close()}
