import {checkJournal} from "./journal.mjs";
// All requests are intercepted, including identity and AI calls.
import {chromium} from "playwright-core";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {harness,origin} from "../cloud/fixtures.js";
import {digest} from "../cloud/google.js";

const {db,env,login,worker} = harness();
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
let cookie=await login("owner");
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
    const res=await worker.fetch(req,env);
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  await p.goto(origin);
  const setup=async()=>{
    await p.click("#tabOnly");
    await p.click("#customProfile [data-cancel].secondary");
    await p.click("#privacySkip");
  };
  await setup();
  await p.fill("#note","temporary");
  await p.click("#noteForm button");
  await p.reload();
  await setup();
  assert.equal(await p.inputValue("#note"),"");
  await p.fill("#note","private workout");
  await p.click("#noteForm button");
  p.once("dialog",d=>d.accept());
  await p.click("#enableCloud");
  await p.waitForFunction(()=>document.querySelector("#cloudNotice").hidden);
  await p.reload();
  assert.equal(await p.inputValue("#note"),"private workout");
  assert(await p.locator("#adminTab").isVisible());
  async function checkAccount(admin) {
    await p.click("#userButton");
    await p.click("#profileButton");
    await p.waitForSelector("#accountPanel[open]");
    assert.equal(await p.locator("#accountPanel input").count(),0);
    assert.doesNotMatch(await p.innerText("#accountPanel"),/GPU|fallback/i);
    await p.click("#accountPanel .close");
    assert.equal(await p.locator("#adminRouting").count(),admin ? 1 : 0);
  }
  await checkAccount(true);
  await checkJournal(p);
  cookie=await login("other");
  await p.reload();
  await setup();
  assert.equal(await p.inputValue("#note"),"");
  assert.equal(await p.locator("#adminTab").isVisible(),false);
  await checkAccount(false);
  await p.click("#openDiary");
  await p.waitForSelector("#pageText:enabled");
  assert.equal(await p.inputValue("#pageText"),"");
  assert.deepEqual(errors,[]);
  console.log("PASS: tab-only reset, transfer to sync, reload, member isolation and admin visibility");
}finally{await b.close();db.close()}
