import assert from "node:assert/strict";

export async function checkRoutine(page) {
  const chosen = await page.locator(".day.selected").getAttribute("data-date");
  await page.locator(".day").filter({hasText:"Mon"}).first().click();
  const toggle = page.locator('#workout [data-act="routine-list"]');
  const rows = page.locator("#workout .exercise");
  const checks = rows.locator(".check");
  for (const [width,height] of [[320,660],[390,820],[1280,800]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(280);
    assert.equal(await rows.count(),1);
    const card = page.locator("#workout");
    const compact = await card.boundingBox();
    assert(await card.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    if (process.env.ROUTINE_SCREEN) await card.screenshot({path:process.env.ROUTINE_SCREEN+width+".png"});
    await toggle.click();
    const total = await rows.count();
    assert(total>1);
    assert.equal(await toggle.getAttribute("aria-expanded"),"true");
    assert.equal(await checks.last().getAttribute("data-i"),String(total-1));
    console.log("Routine",width,total,Math.round((await card.boundingBox()).height),Math.round(compact.height));
    await toggle.click();
  }
  await checks.first().click();
  assert.equal(await checks.first().getAttribute("data-i"),"1");
  await toggle.click();
  assert.equal(await checks.first().getAttribute("aria-pressed"),"true");
  await checks.first().click();
  assert.equal(await checks.first().getAttribute("aria-pressed"),"false");
  assert.equal(await toggle.getAttribute("aria-expanded"),"true");
  await toggle.click();
  await page.locator('.day[data-date="'+chosen+'"]').click();
}
