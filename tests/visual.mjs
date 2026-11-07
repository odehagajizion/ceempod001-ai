// Visual regression: full-page screenshots at desktop, tablet and mobile (plus open-menu states).
// Usage:  node tests/visual.mjs            compare against stored baselines
//         node tests/visual.mjs --update   (re)create baselines for this platform
// Baselines are stored per OS (tests/screenshots/<platform>/) because font rendering differs by OS.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { root, startServer, newPage, launch, VIEWPORTS } from './lib.mjs';

const update = process.argv.includes('--update');
const dir = join(root, 'tests', 'screenshots', process.platform);
await mkdir(dir, { recursive: true });
const actualDir = join(root, 'tests', 'screenshots', '_actual');

const server = await startServer(3101);
const browser = await launch();
let failed = 0;

async function shot(name, viewport, prepare, fullPage = true) {
  const page = await newPage(browser, viewport);
  await page.goto(server.url);
  await page.evaluate(() => document.fonts && document.fonts.ready);
  if (prepare) await prepare(page);
  const buf = await page.screenshot({ fullPage, animations: 'disabled' });
  await page.close();
  const file = join(dir, `${name}.png`);
  if (update || !existsSync(file)) {
    await writeFile(file, buf);
    console.log(`${update ? 'updated' : 'created'}  ${name}.png`);
    return;
  }
  const expected = await readFile(file);
  if (Buffer.compare(expected, buf) === 0) { console.log(`ok       ${name}.png`); return; }
  await mkdir(actualDir, { recursive: true });
  await writeFile(join(actualDir, `${name}.png`), buf);
  console.log(`CHANGED  ${name}.png  (new render saved to tests/screenshots/_actual/)`);
  failed++;
}

await shot('desktop-1440', VIEWPORTS.desktop);
await shot('tablet-768', VIEWPORTS.tablet);
await shot('mobile-390', VIEWPORTS.mobile);
const openMenu = (p) => p.click('.nav-menu');
// Open-menu states: viewport only (keeps the repository small)
await shot('tablet-768-menu-open', VIEWPORTS.tablet, openMenu, false);
await shot('mobile-390-menu-open', VIEWPORTS.mobile, openMenu, false);

await browser.close();
server.stop();
if (failed) { console.error(`\n${failed} screenshot(s) differ from the baseline.`); process.exit(1); }
console.log('\nVisual regression: all screenshots match.');
