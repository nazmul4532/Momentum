const { chromium } = require("playwright-core"),
  fs = require("fs");
(async () => {
  const b = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await b.newPage({ viewport: { width: 1160, height: 800 } });
    p.on("pageerror", (e) => console.log(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") console.log(e.text().slice(0, 90));
    });
    await p.goto("about:blank");
    for (const name of [
      "guides",
      "movements",
      "atlas",
      "home",
      "figure",
      "library",
      "profile",
      "cats",
      "training",
    ])
      await p.addScriptTag({
        content: fs.readFileSync("web/" + name + ".js", "utf8"),
      });
    await p.addStyleTag({
      content: `
@page{size:A4;margin:12mm}*{box-sizing:border-box}body{margin:0;color:#232943;font:14px/1.38 "Segoe UI"}section{height:271mm;break-after:page;display:grid;grid-template-rows:18mm 1fr 1fr 10mm;grid-template-columns:1fr 1fr;gap:4mm}section:last-child{break-after:auto}header,footer{grid-column:span 2;display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #5b49c6}footer{border:none;font-size:12px}header{font-weight:700;font-size:24px}span,b{color:#5943b8}article{padding:14px;border:1px solid #d6d7ea;border-radius:18px;min-width:0;min-height:0}small{color:#5143ac;font-weight:700;letter-spacing:.65px;text-transform:uppercase}h2{margin:4px 0;font-size:19px}figure{background:#f0f0ff;border-radius:11px;margin:10px 0;display:flex;align-items:center;justify-content:center;color:#5943b8}svg{width:46%;height:125px}p{margin:7px 0}a{color:#5143ac}
`,
    });
    console.log(
      await p.evaluate(() => {
        const ids = Object.keys(catalog).sort(
          (a, b) =>
            catalog[a].pattern.localeCompare(catalog[b].pattern) ||
            catalog[a].name.localeCompare(catalog[b].name),
        );
        document.title = "Momentum · Exercise atlas";
        document.body.innerHTML = Array.from(
          { length: Math.ceil(ids.length / 4) },
          (_, i) =>
            "<section><header><div><span>Momentum</span> / Exercise atlas</div><small>" +
            String(i + 1).padStart(2, "0") +
            " / " +
            Math.ceil(ids.length / 4) +
            "</small></header>" +
            ids
              .slice(i * 4, i * 4 + 4)
              .map((id) => {
                const c = catalog[id],
                  hold = c.type === "hold";
                return (
                  "<article><small>" +
                  c.pattern +
                  " · " +
                  c.level +
                  "</small><h2>" +
                  c.name +
                  "</h2>" +
                  c.group +
                  "<figure>" +
                  pose(id, 0) +
                  (hold ? "" : "→" + pose(id, 1)) +
                  "</figure><p><b>Set up</b> " +
                  cues[id][1] +
                  "</p><p><b>" +
                  (hold ? "Hold" : "Move") +
                  "</b> " +
                  cues[id][2] +
                  "</p><p><b>Check</b> " +
                  c.cue +
                  "</p>" +
                  (c.side
                    ? hold
                      ? "<b>Hold each side</b>"
                      : "<b>Reps per side</b>"
                    : "") +
                  "</article>"
                );
              })
              .join("") +
            '<footer>Simplified poses · Stop if you feel pain or dizziness.<a href="https://www.acefitness.org/resources/everyone/exercise-library/">ACE exercise library ↗</a></footer></section>',
        ).join("");
        return [...document.querySelectorAll("article")]
          .filter(
            (a) =>
              a.scrollHeight > a.clientHeight || a.scrollWidth > a.clientWidth,
          )
          .map((a) => a.querySelector("h2").textContent);
      }),
    );
    await p.pdf({
      path: "Momentum-Exercise-Atlas.pdf",
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    await b.close();
  }
})();
