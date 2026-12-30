import {checkRoutine,checkRest,checkTimerAudio} from "./routine.mjs";
import {checkJournal} from "./journal.mjs";
import {chromium} from "playwright-core";
import {spawn} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";

const host = spawn(process.env.TEST_PYTHON || "python", ["tests/browser_host.py"],
  {stdio:["pipe","pipe","inherit"]});
let browser;
try {
  const [buf] = await Promise.race([once(host.stdout,"data"),once(host,"exit").then(()=>{throw Error("fixture exited")})]);
  const origin = "http://127.0.0.1:"+Number(buf.toString());
  browser = await chromium.launch({channel:"chrome",headless:true});
  await checkTimerAudio(browser);
  const page = await browser.newPage({serviceWorkers:"block"});
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on("pageerror", e=>errors.push(e.message));
  await page.route("**/*",route=>new URL(route.request().url()).origin===origin ?
    route.continue() : route.abort());
  await page.goto(origin);
  assert.equal(await page.title(),"Momentum");
  await page.fill("#enter [name=name]","fixture");
  const password=randomUUID();
  for(const field of ["password","again"]) await page.fill("#enter [name="+field+"]",password);
  await page.click("#enter button.primary");
  await page.fill("#customProfile [name=nickname]","Coach <3");
  await page.click("#preferencesForm footer .primary");
  await page.click("#privacySkip");
  await checkRoutine(page);
  await page.fill("#note","Sample <workout>");
  await page.click("#noteForm button");
  await page.waitForFunction(()=>document.querySelector("#noteStatus")?.textContent==="Saved on PC");
  await page.reload();
  await page.waitForSelector("#note");
  assert.equal(await page.inputValue("#note"),"Sample <workout>");
  assert.equal(await page.textContent("#userName"),"Coach <3");
  await checkJournal(page);
  for(const [width,height] of [[320,650],[390,800],[812,375],[1280,760]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(240);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    for(const [button,id] of [["[data-library]","library"],
      ["#coachButton","coachPanel"],["[data-act=session]","session"]]){
      if (id==="session" && !await page.locator(button).count())
        await page.locator(".day").filter({hasText:"Mon"}).first().click();
      await page.locator(button+":visible").first().click();
      const dialog=page.locator("#"+id+"[open]");
      await dialog.waitFor();
      await dialog.evaluate(d=>{d.scrollTop=d.scrollHeight});
      await page.waitForTimeout(200);
      const close=dialog.locator(".close:visible").first();
      assert(await close.evaluate(el=>{
        const b=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
      }),id+" close hidden at "+width);
      await close.click();
      if(id==="session") await page.locator('.day[aria-current="date"]').click();
    }
  }
  // Simulate an abrupt interruption by resuming from a durable timer snapshot.
  await page.locator(".day").filter({hasText:"Mon"}).first().click();
  await page.click("[data-act=session]");
  await page.click("[data-step=go]");
  await page.waitForTimeout(1500);
  await page.click("[data-step=timer]");
  await page.waitForFunction(()=>document.querySelector("#saveStatus")?.textContent==="Saved on PC");
  const elapsed = await page.locator("#timeBar").evaluate(el=>el.value);
  assert(elapsed > 0);
  await page.reload();
  await page.locator(".day").filter({hasText:"Mon"}).first().click();
  await page.click("[data-act=session]");
  assert.match(await page.innerText("#session"),/Saved at/);
  await page.waitForTimeout(1100);
  await page.click("[data-step=go]");
  const restored = await page.locator("#timeBar").evaluate(el=>el.value);
  assert(restored >= elapsed && restored < elapsed+1000);
  await page.click("#session .close");
  const familyCounts=await page.evaluate(()=>{
    const demo=document.createElement("div");
    familyDirectory(demo,Array.from({length:50},(_,i)=>({name:"Member"+i})),
      "Search",r=>"<b>"+r.name+"</b>","Empty");
    const initial=demo.querySelectorAll("b").length;
    demo.querySelectorAll("button")[1].click();
    const second=demo.querySelector("b").textContent;
    const input=demo.querySelector("input");
    input.value="member49";
    input.dispatchEvent(new Event("input"));
    return [initial,second,demo.querySelector(".familyRows").textContent];
  });
  assert.deepEqual(familyCounts,[8,"Member8","Member49"]);
  await checkRest(page);
  assert.deepEqual(errors,[]);
  console.log("PASS: sign-up, profile, saved note, 12 responsive dialog checks and full-page tracking");
} finally {
  host.stdin.end();
  await browser?.close();
}
