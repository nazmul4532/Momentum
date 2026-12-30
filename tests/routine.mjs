import assert from "node:assert/strict";

export async function checkRoutine(page) {
  const flame = page.locator(".dailyFlame");
  const recovery = page.locator("#recovery");
  const previous = await flame.innerText();
  if (await recovery.count() && !(await recovery.isChecked())) {
    await recovery.evaluate(input=>input.click());
    assert(await flame.evaluate(b=>b.classList.contains("lit")));
    await recovery.evaluate(input=>input.click());
    assert.equal(await flame.innerText(),previous);
  }
  await page.setViewportSize({width:320,height:660});
  const openBuddy = () => page.click(".hero [data-custom-buddy]");
  await openBuddy();
  const name = page.locator("#nameCat fieldset [name=cat]");
  assert(await name.isVisible());
  await page.evaluate(()=>document.documentElement.style.fontSize="200%");
  await name.fill("Marshmallow Pancak");
  assert(await page.locator("#catStudio").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.evaluate(()=>document.documentElement.style.fontSize="");
  await name.fill("Mochi <3");
  await page.click("#nameCat [data-look='2']");
  assert.equal(await name.inputValue(),"Mochi <3");
  assert(await page.locator("#catStudio").evaluate(box=>box.scrollWidth<=box.clientWidth+1));
  if(process.env.ROUTINE_SCREEN) await page.locator("#catStudio").screenshot({path:process.env.ROUTINE_SCREEN+"buddy.png"});
  await page.click("#nameCat button[type=submit]");
  await page.waitForFunction(()=>document.body.innerText.includes("Buddy saved"));
  await page.reload();
  await openBuddy();
  assert.equal(await name.inputValue(),"Mochi <3");
  await name.fill("Mochi Junior");
  page.once("dialog",dialog=>dialog.accept());
  await page.click("#nameCat button[type=submit]");
  await openBuddy();
  assert.equal(await name.inputValue(),"Mochi Junior");
  assert.equal(await page.locator("#catList option").count(),2);
  await page.click("#newCat");
  assert.equal(await name.inputValue(),"");
  await name.fill("Luna");
  await page.click("#nameCat button[type=submit]");
  await openBuddy();
  assert.equal(await page.locator("#catList option").count(),3);
  await page.click("#catStudio .close");
  await page.setViewportSize({width:320,height:600});
  const buddyLabel=page.locator("#buddyButtonName");
  await buddyLabel.evaluate(e=>{e.dataset.saved=e.textContent;e.textContent="Marshmallow Pancak"});
  assert(await page.evaluate(()=>{
    const coach=document.querySelector("#coachButton").getBoundingClientRect();
    const status=document.querySelector(".side-bottom").getBoundingClientRect();
    return coach.left>=status.right && coach.right<=innerWidth;
  }),"Long buddy names overlap the sync status");
  await buddyLabel.evaluate(e=>{e.textContent=e.dataset.saved;delete e.dataset.saved});
  await page.click(".hero [data-act=plan-week]");
  const planner=page.locator("#planner[open]");
  const submit=planner.locator("button[type=submit]");
  for (const end of [false,true]) {
    await planner.evaluate((box,bottom)=>box.scrollTop=bottom?box.scrollHeight:0,end);
    assert(await submit.evaluate(btn=>{
      const r=btn.getBoundingClientRect();
      return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===btn;
    }),"Planner action must be reachable");
  }
  await planner.locator("[name=preference]").selectOption("Freehand");
  assert(await planner.locator("#planStyle").isHidden());
  await planner.locator(".close").click();
  const chosen = await page.locator(".day.selected").getAttribute("data-date");
  await page.locator(".day").filter({hasText:"Mon"}).first().click();
  const toggle = page.locator('#workout [data-act="routine-list"]');
  const rows = page.locator("#workout .exercise");
  const checks = rows.locator(".check");
  for (const [width,height] of [[320,660],[390,820],[791,900],[1024,860],[1280,800],[1680,960]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(280);
    if ([320,390,1280].includes(width)) {
      const customize=page.locator(".hero [data-custom-buddy]");
      assert(await customize.isVisible());
      assert(await customize.evaluate(b=>b.getBoundingClientRect().bottom <= document.querySelector(".hero").getBoundingClientRect().bottom+1));
      if (process.env.ROUTINE_SCREEN) await page.locator(".hero").screenshot({path:process.env.ROUTINE_SCREEN+width+"hero.png"});
      await customize.click();
      await page.waitForSelector("#catStudio[open] #nameCat");
      if (width===390) {
        await page.locator("#nameCat .catActions button[type=submit]").click();
        await page.waitForSelector("#catStudio[open]",{state:"detached"});
        assert.equal(await page.locator("#companion[open]").count(),0);
      } else await page.click("#catStudio .close");
      await page.click(".hero .dailyFlame");
      assert.equal(await page.locator("#achievementGallery[open] .dayTrail span").count(),7);
      await page.click("#achievementGallery .close");
      await page.click(".milestones [data-awards]");
      const gallery=page.locator("#achievementGallery[open]");
      assert.equal(await gallery.locator(".badgeSeries").count(),12);
      assert(await gallery.evaluate(box=>{
        box.scrollTop=box.scrollHeight;
        return box.scrollWidth<=box.clientWidth+1 && box.querySelector(".close").getBoundingClientRect().top>=0;
      }));
      await gallery.locator(".close").click();
      await page.evaluate(()=>window.scrollTo(0,0));
    }
    const help=await page.locator("#aboutShortcut").boundingBox();
    assert(help && help.x>=0 && help.x+help.width<=width);
    if(width<=900){
      const account=await page.locator("#userButton").boundingBox();
      assert(account.x+account.width<=width && account.x>help.x+help.width,JSON.stringify({width,account,help}));
    }
    assert.equal(await rows.count(),1);
    const card = page.locator("#workout");
    const compact = await card.boundingBox();
    assert(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    if (process.env.ROUTINE_SCREEN) await card.screenshot({path:process.env.ROUTINE_SCREEN+width+".png"});
    const layout = async () => page.evaluate(() => {
      const box = selector => {
        const r=document.querySelector(".daily "+selector).getBoundingClientRect();
        return [r.left,r.top,r.right,r.bottom].map(Math.round);
      };
      return ["#workout",".workoutNotes",".goals",".milestones",".planner"].map(box);
    });
    const [routine,notes,activity,milestones,week] = await layout();

    assert.equal(notes[0],routine[0]);
    assert(notes[1]>=routine[3] && notes[1]-routine[3]<25);
    assert(activity[1]>=notes[3] && activity[1]-notes[3]<25);
    if (width>790) {
      assert(milestones[0]>=routine[2]);
      assert.equal(milestones[1],routine[1]);
      assert(Math.abs(activity[3]-week[3])<140,"Large gap under the collapsed routine");
    } else assert(milestones[1]>=activity[3]);
    assert(week[1]>=milestones[3] && week[1]-milestones[3]<25);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if (process.env.ROUTINE_SCREEN && width===1280) await page.locator(".daily").screenshot({path:process.env.ROUTINE_SCREEN+"daily.png"});
    if(width===1280) await page.fill("#note","Keep this draft");
    await toggle.click();
    const total = await rows.count();
    assert(total>1);
    if (width>790 && total>=6) {
      const [full,tracking,log,awards] = await layout();
      assert(tracking[0]>=full[2] && tracking[1]===full[1]);
      assert(awards[1]>=log[3] && awards[1]-log[3]<25);
    }
    assert.equal(await toggle.getAttribute("aria-expanded"),"true");
    assert.equal(await checks.last().getAttribute("data-i"),String(total-1));
    if(width===1280){
      // Check intermediate list sizes without changing the saved fixture plan.
      for (const count of [5,4,3,2]) {
        await rows.last().evaluate((row,n)=>{
          while(row.parentElement.children.length>n) row.parentElement.firstElementChild.remove();
        },count);
        const [full,tracking,log,awards,planner] = await layout();
        assert(awards[0]>=full[2] && planner[1]>=awards[3]);
        assert(log[0]===full[0] && log[1]>=full[3]);
        assert(count<4 ? tracking[0]===full[0] : tracking[0]>=full[2]);
      }
    }
    console.log("Routine",width,total,Math.round(compact.height));
    await toggle.click();
    if(width===1280) {
      assert.equal(await page.inputValue("#note"),"Keep this draft");
      await page.fill("#note","");
    }
  }
  await checks.first().click();
  assert.equal(await checks.first().getAttribute("data-i"),"1");
  await toggle.click();
  assert.equal(await checks.first().getAttribute("aria-pressed"),"true");
  await checks.first().click();
  assert.equal(await checks.first().getAttribute("aria-pressed"),"false");
  assert.equal(await toggle.getAttribute("aria-expanded"),"true");
  await toggle.click();
  for (const [day,n] of [["Sun",0],["Tue",1]]) {
    await page.locator(".day").filter({hasText:day}).first().click();
    assert.equal(await rows.count(),n);
    assert.equal(await toggle.count(),0);
    const workout=await page.locator("#workout").boundingBox();
    const notes=await page.locator(".workoutNotes").boundingBox();
    assert.equal(notes.x,workout.x);
    assert(Math.abs(notes.y-workout.y-workout.height)<25);
  }
  await page.setViewportSize({width:320,height:650});
  await page.click('[data-act="session"]');
  const bar=page.locator("#session .mini-player");
  assert.equal(await bar.locator("button").count(),2);
  const timer=page.locator('#session [data-step="bell"]');
  assert.equal(await timer.count(),0);
  await bar.getByRole("button",{name:"Mute music",exact:true}).click();
  assert.equal(await page.getAttribute("#muteShortcut","aria-pressed"),"true");
  assert.doesNotMatch(await bar.innerText(),/Playing|Paw Power/);
  await bar.locator('[data-sound="music"]').click();
  const music=page.locator("#musicPanel");
  const add=music.locator('[data-sound="builtin"]');
  assert(!await add.isVisible());
  await music.locator("[data-remove-song]").first().click();
  assert(await add.isVisible());
  await add.click();
  assert(!await add.isVisible());
  await music.locator(".close").click();
  await bar.getByRole("button",{name:"Unmute music",exact:true}).click();
  assert.equal(await page.getAttribute("#muteShortcut","aria-pressed"),"false");
  await page.click("#session .close");
  await page.setViewportSize({width:1680,height:960});
  await page.locator('.day[data-date="'+chosen+'"]').click();
}

export async function checkRest(page) {
  await page.setViewportSize({width:320,height:680});
  await page.click(".nav[data-view=today]");
  await page.locator(".day").filter({hasText:"Mon"}).first().click();
  await page.click('[data-act="session"]');
  const load=page.locator('#session [data-kg="1"]');
  await load.fill("4.5");
  assert(await page.locator("#session .lineup").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await page.click('[data-step="go"]');
  assert.equal(await page.locator('[data-step="extend"]').count(),0);
  page.once("dialog",dialog=>dialog.accept());
  await page.click('[data-step="early"]');
  const add=page.locator('[data-step="extend"]');
  const timer=page.locator('[data-step="timer"]');
  assert.equal(await page.getAttribute("#timeBar","max"),"60000");
  await add.click();
  await timer.click();
  const elapsed=await page.locator("#timeBar").evaluate(el=>el.value);
  await add.click();
  assert.equal(await timer.innerText(),"Resume");
  assert.equal(await page.locator("#timeBar").evaluate(el=>el.value),elapsed);
  assert.equal(await page.getAttribute("#timeBar","max"),"80000");
  assert.equal(await page.innerText("#restTotal"),"01:20 total");
  assert(await page.locator("#session").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.waitForFunction(()=>["Saved on PC","Synced"].includes(document.querySelector("#saveStatus")?.textContent));
  await page.reload();
  await page.locator(".day").filter({hasText:"Mon"}).first().click();
  await page.click('[data-act="session"]');
  await page.click('[data-step="go"]');
  assert.equal(await page.getAttribute("#timeBar","max"),"80000");
  assert.equal(await timer.innerText(),"Pause");
  const bell=page.locator('#session [data-step="bell"]');
  await page.click('#session [data-sound="mute"]');
  assert.equal(await page.getAttribute("#muteShortcut","aria-pressed"),"true");
  assert.equal(await bell.count(),0);
  // Sample the actual gain output, with the music channel muted.
  await page.evaluate(()=>{
    const proto=AudioContext.prototype, create=proto.createOscillator;
    window.pulses=[];
    proto.createOscillator=function(){
      const node=create.call(this), connect=node.connect.bind(node);
      node.connect=gain=>{
        const result=connect(gain), analyser=this.createAnalyser();
        gain.connect(analyser);
        const samples=new Float32Array(analyser.fftSize), pulse={peak:0};
        window.pulses.push(pulse);
        const id=setInterval(()=>{
          analyser.getFloatTimeDomainData(samples);
          pulse.peak=Math.max(pulse.peak,...samples);
        },20);
        node.addEventListener("ended",()=>clearInterval(id));
        return result;
      };
      return node;
    };
    window.restoreSound=()=>{proto.createOscillator=create};
  });
  await add.click();
  await page.waitForFunction(()=>window.pulses[0]?.peak>0.04,null,{timeout:3000});
  assert.deepEqual(await page.evaluate(()=>window.pulses.map(p=>p.peak>0)),[true,false]);
  assert.equal(await page.getAttribute("#timeBar","max"),"90000");
  await page.evaluate(()=>window.restoreSound());
  await page.click('#session [data-sound="mute"]');
  await page.click('[data-step="done"]');
  assert.equal(await load.inputValue(),"4.5");
  assert.equal(await add.count(),0);
  await page.click("#session .close");
  await page.setViewportSize({width:1280,height:760});
}

// Render the actual timer signal in Chrome without access to a microphone.
export async function checkTimerAudio(browser) {
  const test = await browser.newPage();
  try {
    await test.addScriptTag({path:"web/sound.js"});
    const peaks=await test.evaluate(async()=>{
      const rate=48000;
      const context=new OfflineAudioContext(1,rate*5,rate);
      context.resume=async()=>{};
      window.AudioContext=function(){return context};
      workoutAudio.unlock();
      workoutAudio.levels(0,0,true); // old muted profile, muted music
      workoutAudio.cue(1500);
      workoutAudio.cancel();
      workoutAudio.cue(4000);
      workoutAudio.preview(true);
      const data=(await context.startRendering()).getChannelData(0);
      return [0,0.5,1,1.5,2,2.5,3,3.5,4,4.33,4.8].map(t=>{
        const start=Math.round(rate*t);
        return Math.max(...data.slice(start,start+rate/10))>0.01;
      });
    });
    assert.deepEqual(peaks,[true,false,true,false,true,false,true,false,true,true,false]);
  } finally {await test.close()}
}
