// Makes the image files Next.js serves by convention, from the brand mark and self-hosted fonts:
//   app/favicon.ico, app/apple-icon.png, app/opengraph-image.png
// Run by hand after a brand change: node scripts/brand/make-images.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const svg = (await readFile(join(root, 'app/icon.svg'), 'utf8')).replace(
  /width="512" height="512"/,
  '',
);
const font = async (name) =>
  `data:font/woff2;base64,${(await readFile(join(root, 'public/fonts', name))).toString('base64')}`;

const browser = await chromium.launch();
async function render(width, height, body, transparent = false) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(
    `<style>*{margin:0;box-sizing:border-box}svg{display:block}</style>${body}`,
  );
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ omitBackground: transparent });
  await page.close();
  return png;
}

// favicon.ico: a small container around PNG images.
const sizes = [16, 32, 48];
const pngs = [];
for (const s of sizes)
  pngs.push(await render(s, s, `<div style="width:${s}px">${svg}</div>`, true));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((s, i) => {
  const at = 6 + 16 * i;
  head.writeUInt8(s, at);
  head.writeUInt8(s, at + 1);
  head.writeUInt16LE(1, at + 4);
  head.writeUInt16LE(32, at + 6);
  head.writeUInt32LE(pngs[i].length, at + 8);
  head.writeUInt32LE(offset, at + 12);
  offset += pngs[i].length;
});
await writeFile(join(root, 'app/favicon.ico'), Buffer.concat([head, ...pngs]));

// Phone home screens show no transparency, so this one has a white background and some room.
await writeFile(
  join(root, 'app/apple-icon.png'),
  await render(180, 180, `<div style="background:#fff;padding:22px;height:180px">${svg}</div>`),
);

const inter = await font('inter-latin.woff2');
const jakarta = await font('plus-jakarta-sans-latin.woff2');
await writeFile(
  join(root, 'app/opengraph-image.png'),
  await render(
    1200,
    630,
    `<style>
      @font-face{font-family:Inter;src:url(${inter});font-weight:100 900}
      @font-face{font-family:Jakarta;src:url(${jakarta});font-weight:200 800}
      .c{width:1200px;height:630px;background:#fff;padding:72px 80px;display:flex;flex-direction:column;
        justify-content:space-between;color:#10152D;position:relative;overflow:hidden}
      .b{display:flex;align-items:center;gap:16px;font:700 46px Inter;letter-spacing:-1.4px}
      .b div{width:72px}.b i,h1 i{font-style:normal;color:#4338E8}
      h1{font:800 84px/1.06 Jakarta;letter-spacing:-3px;width:760px}
      p{font:500 28px/1.4 Inter;color:#4B5870}
      .m{position:absolute;right:-90px;top:95px;width:440px}
    </style>
    <div class="c"><div class="b"><div>${svg}</div><span>ceem<i>pod</i></span></div>
    <h1>Real-world experience. <i>Built together.</i></h1>
    <p>Experience. Collaborate. Contribute. Build.</p><div class="m">${svg}</div></div>`,
  ),
);
await browser.close();
