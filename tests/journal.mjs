import assert from "node:assert/strict";

export async function checkJournal(page) {
  const text="Today I wrote <a note>. ".repeat(150);
  await page.click("#openDiary");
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
  await page.click("#pageClose");
  await page.click("#openDiary");
  await page.waitForSelector("#pageEdit:visible");
  assert.equal(await page.inputValue("#pageText"),text);
  assert(await page.locator("#pageText").evaluate(e=>e.readOnly));
  await page.click("#pageArchive");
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
    assert(metrics.overflow<=1 && metrics.scroll<=1);
    assert(metrics.ratio>=(height<500?.62:.69));
  }
  await page.click("#showHistory");
  assert.equal(await page.textContent("#pagePreview"),"Final draft");
  await page.keyboard.press("Escape");
  await page.click("#pageClose");
  await page.setViewportSize({width:1280,height:760});
}
