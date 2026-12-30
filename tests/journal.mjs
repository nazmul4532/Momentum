import assert from "node:assert/strict";

export async function checkJournal(page) {
  await page.click("#userButton");
  await page.click("#buddyPreferences");
  const settings=page.locator("#personalPanel");
  await settings.locator("[data-custom-buddy]").click();
  await page.waitForSelector("#catStudio[open] #nameCat");
  await page.click("#catStudio .close");
  assert(await settings.locator("#companionTone").isVisible());
  assert(await settings.locator("#useNotes").isVisible());
  await settings.locator("#companionTone").selectOption("Calm");
  await page.waitForFunction(()=>document.querySelector("#toneHint")?.textContent.includes("patient"));
  await settings.locator("#companionTone").selectOption("Warm");
  await page.waitForFunction(()=>document.querySelector("#toneHint")?.textContent.includes("encouraging"));
  assert.deepEqual(await settings.locator("#companionTone option").evaluateAll(items=>items.map(o=>o.value)),
    ["Warm","Playful","Direct","Calm"]);
  assert.equal(await settings.locator("[data-permission]").count(),5);
  const viewport=page.viewportSize();
  await settings.locator(".reportPrefs summary").click();
  for (const width of [320,480,1280]) {
    await page.setViewportSize({width,height:720});
    assert(await settings.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const choice=settings.locator('[data-permission="chatContext"]');
    const box=await choice.boundingBox();
    const label=await choice.locator("..").locator("span").boundingBox();
    assert(label.x>=box.x+box.width && Math.abs(label.y+label.height/2-box.y-box.height/2)<2);
    assert(label.x+label.width<=width);
  }
  await page.setViewportSize(viewport);
  assert.equal(await settings.locator("[data-personal],[data-energy],#newTrack,#stopReminder").count(),0);
  assert.match(await settings.locator("h2").textContent(),/Settings/);
  await settings.locator(".close").click();
  await page.click("#userButton");
  assert.equal(await page.locator("#userMenu button").first().innerText(),"My profile");
  await page.keyboard.press("Escape");
  await page.emulateMedia({reducedMotion:"reduce",colorScheme:"dark"});
  const exercises=page.locator(".nav[data-view=library]");
  await exercises.click();
  await page.waitForSelector("#library:not([hidden])");
  assert.equal(await exercises.getAttribute("aria-current"),"page");
  assert.equal(await page.locator("dialog[open]").count(),0);
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:720});
    const library=page.locator("#library");
    assert(await library.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Library overflow at "+width);
    if(process.env.ROUTINE_SCREEN) await page.screenshot({path:process.env.ROUTINE_SCREEN+width+"library.png"});
  }
  await page.locator("#library [data-shelf=All]").click();
  await page.click("#moreMoves");
  await page.evaluate(()=>window.scrollTo(0,600));
  await page.waitForTimeout(250);
  assert(await page.locator("#findMove").evaluate(input=>{
    const r=input.getBoundingClientRect();
    return document.elementFromPoint(r.left+15,r.top+r.height/2)===input;
  }), "Exercise search hidden while scrolling");
  await page.fill("#findMove","squat");
  await page.click("#library .tile");
  await page.waitForSelector("#guide[open]");
  await page.keyboard.press("Escape");
  assert.equal(await page.inputValue("#findMove"),"squat");
  await page.locator("#aboutShortcut").focus();
  await page.keyboard.press("Enter");
  await page.waitForSelector("#aboutPanel:not([hidden])");
  assert.equal(await page.locator("#aboutShortcut").getAttribute("aria-current"),"page");
  assert.equal(await page.locator("dialog[open]").count(),0);
  await page.goBack();
  await page.waitForSelector("#library:not([hidden])");
  assert.equal(await page.inputValue("#findMove"),"squat");
  await page.click("#browseBack");
  await page.waitForSelector("#library",{state:"hidden"});
  await page.click("#aboutShortcut");
  const help=page.locator("#aboutPanel");
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:width===320?560:760});
    await help.locator(".helpNav [data-help=Guide]").click();
    assert(await help.locator("summary").count()>=20);
    if (width===320 && process.env.ROUTINE_SCREEN)
      await help.screenshot({path:process.env.ROUTINE_SCREEN+"guide.png"});
    assert(await help.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await help.locator("#helpSearch").fill("kg each");
    assert.equal(await help.locator("summary").count(),1);
    await help.locator("#helpSearch").fill("<img src=x>");
    assert(await help.getByText(/No matches/).isVisible());
    await help.locator("[data-help=Terms]").click();
    assert.match(await help.innerText(),/legal rights/);
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    assert(await page.locator("#aboutShortcut").isVisible());
    await help.locator("[data-help=Tour]").click();
    for(let i=1;i<=6;i++){
      assert.match(await help.locator(".helpTour h3").innerText(),new RegExp(i+" of 6"));
      if(i===3) assert(await help.locator(".tourArt svg").count()>=2);
      await help.locator(".tourActions .primary").click();
    }
    await help.getByRole("button",{name:"About Us"}).click();
    assert(await help.getByText("Why we built Momentum").isVisible());
    assert.equal(await help.locator("summary").count(),0);
    assert(await help.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    assert(await help.locator("#helpSearch").isHidden());
    await help.locator("[data-help=FAQ]").click();
    assert.equal(await help.getByText("Why we built Momentum").count(),0);
    assert(await help.locator("#helpSearch").isVisible());
    assert(await help.locator("summary").count()>=15);
  }
  // A 740 x 360 window at 200% browser zoom exposes 370 x 180 CSS pixels.
  // Also check doubled text on a normally sized landscape phone.
  for(const scale of [1,2]){
    const width=740/scale, height=360/scale;
    await page.setViewportSize({width,height});
    await help.evaluate((e,scale)=>e.style.fontSize=scale===1?"200%":"",scale);
    await help.locator("[data-help=Terms]").click();
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    assert(await page.locator("#aboutShortcut").isVisible());
    const wide=await help.evaluate(e=>[e,...e.querySelectorAll("*")].filter(n=>n.clientWidth && n.scrollWidth>n.clientWidth+1).map(n=>[n.id||n.className||n.tagName,n.clientWidth,n.scrollWidth]));
    assert.deepEqual(wide,[], "Help overflow at "+width+JSON.stringify(wide));
  }
  await page.emulateMedia({reducedMotion:"no-preference",colorScheme:"light"});
  await page.setViewportSize(viewport);
  await help.locator("[data-help=Tour]").click();
  await help.locator("[data-jump=settings]").click();
  assert.equal(await help.isVisible(),false);
  assert(await page.locator("#settingsForm").isVisible());
  await page.click(".nav[data-view=today]");
  await page.click("#coachButton");
  await page.fill("#prompt","Unsent draft");
  await page.click("#chatTools");
  assert(await page.locator("#coachOptions .reportPicker").isVisible());
  assert(await page.locator("#coachOptions #dictate").isVisible());
  await page.click("#coachOptions [data-about]");
  await help.locator("[data-help=FAQ]").click();
  await help.locator("summary").filter({hasText:"Can my companion read my journal?"}).click();
  await page.click('[data-explain="journal"]');
  assert.equal(await page.inputValue("#prompt"),"Unsent draft");
  assert.match(await page.innerText("#chatLog"),/stay out of automatic AI prompts/);
  assert.equal(await page.locator("#power").count(),0);
  const log = await page.innerText("#chatLog");
  for (let i=0;i<2;i++) {
    await page.click("#chatTools");
    await page.click("#coachOptions [data-personal=buddy]");
    const ai = settings.locator("#buddyAI");
    const enabled = await ai.isChecked();
    await ai.click();
    assert.equal(await ai.isChecked(),!enabled);
    await settings.locator(".close").click();
    assert.equal(await page.inputValue("#prompt"),"Unsent draft");
    assert.equal(await page.innerText("#chatLog"),log);
  }
  await page.fill("#prompt","What are the AI limits?");
  await page.click("#chatForm button");
  assert.match(await page.innerText("#chatLog"),/40 AI attempts|host PC/);
  await page.click("#coachPanel .close");
  await page.click(".nav[data-view=today]");
  const text="Today I wrote <a note>. ".repeat(150);
  await page.click("#openDiary:visible, .dailyShortcuts [data-write-today]:visible");
  await page.fill("#pageText",text);
  await page.click("#pageSave");
  await page.waitForSelector("#pageEdit:visible");
  await page.click("#pageEdit");
  await page.fill("#pageText","Second draft");
  await page.waitForFunction(()=>!document.querySelector("#removePage").disabled && document.querySelector("#discardPage").hidden);
  await page.fill("#pageText","Final draft");
  await page.click("#pageSave");
  await page.click("#showHistory");
  assert.equal(await page.locator("#pageVersions option").count(),1);
  assert.equal(await page.textContent("#pagePreview"),text);
  page.once("dialog",d=>d.accept());
  await page.click("#pageRestore");
  await page.waitForSelector("#pageEdit:visible");
  await page.click(".nav[data-view=today]");
  await page.waitForSelector("#diary[hidden]",{state:"attached"});
  await page.click("#openDiary:visible, .dailyShortcuts [data-write-today]:visible");
  await page.waitForSelector("#pageEdit:visible");
  assert.equal(await page.inputValue("#pageText"),text);
  assert.equal(await page.textContent("#heading"),"Journal");
  assert.equal(await page.locator("dialog[open]").count(),0);
  assert(await page.locator("#pageText").evaluate(e=>e.readOnly));
  await page.click("#pageArchive");
  const cloud=await page.locator("body[data-member]").count();
  assert.match(await page.innerText("#savedDays"),cloud ? /Encrypted and synced/ : /Saved on your PC/);
  await page.locator("#pageList button").first().click();
  await page.waitForSelector("#pageText:enabled");
  for(const [width,height] of [[320,650],[390,800],[740,360],[812,375],[1280,760],[1920,1080]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(300);
    const metrics=await page.evaluate(()=>{
      const journal=document.querySelector("#diary"), entry=document.querySelector("#pageText");
      return {width:innerWidth,ratio:entry.clientHeight/innerHeight,
        overflow:journal.scrollWidth-journal.clientWidth,scroll:journal.scrollHeight-journal.clientHeight};
    });
    console.log("Journal",metrics);
    if(process.env.MOMENTUM_SCREENSHOTS) await page.screenshot({path:process.env.TEMP+"/journal"+width+".png"});
    const mobile=width<=900;
    assert.equal(await page.locator("#openHabits").isVisible(),!mobile);
    assert.equal(await page.locator("#openDiary").isVisible(),!mobile);
    if(mobile) assert(await page.locator("nav .nav:visible").count()<=5);
    for(const id of ["pageEdit","pageArchive",...(mobile?[]:["openHabits"])]){
      assert(await page.locator("#"+id).evaluate(el=>{
        const r=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),id+" at "+width);
    }
    assert(metrics.overflow<=1 && metrics.scroll<=1);
    assert(metrics.ratio>=(height < 500 ? .35 : .5));
    await page.click("#focusEntry");
    assert(await page.locator("#pageText").evaluate(e=>e.clientHeight/innerHeight>.78));
    assert.equal(await page.inputValue("#pageText"),text);
    await page.click("#focusEntry");
  }
  await page.click("#showHistory");
  assert.equal(await page.textContent("#pagePreview"),"Final draft");
  await page.keyboard.press("Escape");
  await page.click(".nav[data-view=today]");
  await page.waitForSelector("#diary[hidden]",{state:"attached"});
  await page.setViewportSize({width:1280,height:760});
  for (const width of [390,1280]) {
    await page.setViewportSize({width,height:800});
    if(width<=900){
      await page.click(".dailyShortcuts [data-view=habits]");
      await page.waitForSelector("#habitBoard:visible");
      await page.click(".nav[data-view=today]");
      await page.click(".dailyShortcuts [data-write-today]");
      await page.waitForSelector("#pageEdit:visible");
      await page.click(".nav[data-view=today]");
    }
    await page.click(".dailyShortcuts [data-personal=goals]");
    const panel=page.locator("#personalPanel");
    const journal=await panel.locator("[data-write-today]").boundingBox();
    const weigh=await panel.locator("[data-view=weight]").boundingBox();
    const habits=await panel.locator("[data-habits]").boundingBox();
    assert(journal.x<weigh.x && weigh.y<habits.y);
    await panel.locator("[data-view=weight]").click();
    await page.waitForSelector("#weightLog");
    assert(!await panel.isVisible());
    await page.click(".nav[data-view=today]");
  }
  await page.click(".dailyShortcuts [data-personal=goals]");
  await page.click("#personalPanel [data-write-today]");
  await page.click("#pageEdit");
  await page.fill("#pageText","");
  await page.click("#openHabits");
  assert(await page.locator("#pageText").isVisible());
  await page.fill("#pageText","Saved on tab switch");
  await page.click("#openHabits");
  await page.waitForSelector('#openHabits[aria-current="page"]');
  assert.equal(await page.locator("dialog[open]").count(),0);
  await page.click("#habitList [data-add-habit]");
  await page.fill("#habitName","Read");
  await page.click("#habitForm .primary");
  await page.click('#habitBoard [aria-current="date"]');
  await page.click("#openDiary");
  await page.waitForSelector("#pageEdit:visible");
  assert.equal(await page.inputValue("#pageText"),"Saved on tab switch");
  // Cross a month boundary and leave a partial last page.
  for (let n=1;n<=11;n++) {
    const date=n===11?"2020-02-01":"2020-01-"+String(n).padStart(2,"0");
    await page.fill("#pageDate",date);
    await page.waitForSelector("#pageText:not([readonly]):enabled");
    await page.fill("#pageText","Fixture "+date);
    await page.click("#pageSave");
    await page.waitForSelector("#pageEdit:visible");
  }
  await page.setViewportSize({width:320,height:650});
  await page.click("#pageArchive");
  const list=page.locator("#pageList");
  assert.equal(await list.locator("[data-page]").count(),10);
  await list.locator('[aria-label="Older entries"]').click();
  assert.equal(await list.locator("[data-page]").count(),2);
  await list.locator("select").selectOption("2020-02");
  assert.equal(await list.locator("[data-page]").count(),1);
  assert(await list.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await list.locator("[data-page]").click();
  await page.waitForSelector("#pageEdit:visible");
  assert.equal(await page.inputValue("#pageText"),"Fixture 2020-02-01");
  await page.setViewportSize({width:1280,height:760});
  await page.click("#openHabits");
  await page.waitForSelector('#habitBoard [aria-current="date"][aria-pressed="true"]');
  await page.setViewportSize({width:320,height:650});
  assert(await page.locator("#habitBoard").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.click("#habitPrev");
  await page.click("#habitToday");
  await page.setViewportSize({width:1280,height:760});
  await page.click(".nav[data-view=today]");
}
