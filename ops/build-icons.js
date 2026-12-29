// Rasterize the shared SVG at native sizes, then pack Windows' PNG-based ICO.
const { chromium } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");
process.chdir(path.join(__dirname, ".."));
(async () => {
  const browser = await chromium.launch({channel:"chrome"});
  try {
    const page = await browser.newPage();
    const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 192, 256, 512];
    const source = fs.readFileSync("web/buddy.svg", "utf8");
    const images = await page.evaluate(async ({sizes, source}) => {
      const results = [];
      for (const size of sizes) {
        const svg = source.replace('<svg ', '<svg width="1024" height="1024" ');
        const cat = new Image();
        cat.src = "data:image/svg+xml," + encodeURIComponent(svg);
        await cat.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.scale(size/512, size/512);
        const background = ctx.createLinearGradient(80, 8, 440, 512);
        background.addColorStop(0,"#d4cbff");
        background.addColorStop(1,"#8973ff");
        ctx.fillStyle = background;
        ctx.beginPath();
        ctx.roundRect(0,0,512,512,size < 192 || size === 256 ? 106 : 0);
        ctx.fill();
        ctx.imageSmoothingQuality = "high";
        const w = size <=32 ? 474:404;
        ctx.drawImage(cat,(512-w)/2-9,(512-w)/2+5,w,w);
        results.push(canvas.toDataURL().split(",")[1]);
      }
      return results;
    }, {sizes, source});
    const pngs=images.map(value=>Buffer.from(value,"base64"));
    for (const n of [192,512]) fs.writeFileSync("web/app"+n+".png",pngs[sizes.indexOf(n)]);
    pngs.pop();
    const header=Buffer.alloc(6+16*pngs.length);
    header.writeUInt16LE(1,2);
    header.writeUInt16LE(pngs.length,4);
    let offset=header.length;
    pngs.forEach((png,i)=>{
      const p=6+i*16;
      header[p]=header[p+1]=sizes[i]%256;
      header.writeUInt16LE(1,p+4);
      header.writeUInt16LE(32,p+6);
      header.writeUInt32LE(png.length,p+8);
      header.writeUInt32LE(offset,p+12);
      offset+=png.length;
    });
    fs.writeFileSync("Momentum.ico",Buffer.concat([header,...pngs]));
  } finally {
    await browser.close();
  }
})();
