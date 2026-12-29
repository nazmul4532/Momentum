// Rasterize the shared SVG at native sizes, then pack Windows' PNG-based ICO.
const { chromium } = require("playwright-core");
const fs = require("node:fs");
const path = require("node:path");
process.chdir(path.join(__dirname, ".."));
(async () => {
  const browser = await chromium.launch({channel:"chrome"});
  try {
    const page = await browser.newPage();
    await page.addScriptTag({path:"web/cats.js"});
    const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 192, 256];
    const { images, mobile, svg } = await page.evaluate(async sizes => {
      async function rasterize(size, square = false) {
        const svg = buddyTile(undefined, square, size <= 32)
          .replace('<svg ', '<svg width="1024" height="1024" ');
        const cat = new Image();
        cat.src = "data:image/svg+xml," + encodeURIComponent(svg);
        await cat.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(cat, 0, 0, size, size);
        return canvas.toDataURL().split(",")[1];
      }
      return {
        images: await Promise.all(sizes.map(n => rasterize(n))),
        mobile: await Promise.all([192,512].map(n => rasterize(n, true))),
        svg: catSVG()
      };
    }, sizes);
    fs.writeFileSync("web/buddy.svg", svg.replaceAll("\n", require("node:os").EOL) + require("node:os").EOL);
    const pngs=images.map(value=>Buffer.from(value,"base64"));
    [192,512].forEach((n,i)=>fs.writeFileSync("web/app"+n+".png",Buffer.from(mobile[i],"base64")));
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
