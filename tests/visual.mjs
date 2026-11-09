// Visual regression for the Next.js app: full-page screenshots of the landing page (desktop, tablet,
// mobile, open-menu states) and the app shell (/home at three sizes).
// Usage:  node tests/visual.mjs            compare against the stored baselines
//         node tests/visual.mjs --update   (re)create baselines for this platform
//
// Baselines are stored per OS (tests/screenshots/<platform>/) because font rendering differs by OS.
// Since Phase 2 A1 the fonts are self-hosted, so the Next.js render uses the real fonts offline and no
// longer matches a font-blocked render of the legacy page. Landing parity with the Phase 0 page is checked
// separately, with real fonts on both sides, by tests/legacy-parity.mjs.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { root, startServer, newPage, launch, open, useTestSession, VIEWPORTS, TARGET } from './lib.mjs';

const update = process.argv.includes('--update');
const dir = join(root, 'tests', 'screenshots', process.platform);
await mkdir(dir, { recursive: true });
const actualDir = join(root, 'tests', 'screenshots', '_actual');
const diffDir = join(root, 'tests', 'screenshots', '_diff');

if (TARGET !== 'next') { console.log('Visual baselines are for the Next.js app. For the Phase 0 page use: node tests/legacy-parity.mjs'); process.exit(0); }
const server = await startServer(3101);
const browser = await launch();
// Batch C1: /home needs a session (a test account in the local auth stand-in).
await useTestSession(browser, server);
let failed = 0;
console.log(`Target: ${TARGET}${update ? ' (updating baselines)' : ''}`);

function compare(expectedBuf, actualBuf) {
  const a = PNG.sync.read(expectedBuf), b = PNG.sync.read(actualBuf);
  if (a.width !== b.width || a.height !== b.height) return { sizeMismatch: `${a.width}x${a.height} vs ${b.width}x${b.height}` };
  const diff = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0 });
  return { diffPixels: n, total: a.width * a.height, diffPng: PNG.sync.write(diff) };
}

async function shot(name, viewport, prepare, fullPage = true, path = '/') {
  const page = await newPage(browser, viewport);
  await open(page, server.url + path);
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
  if (Buffer.compare(expected, buf) === 0) { console.log(`ok       ${name}.png  (byte-identical)`); return; }
  const r = compare(expected, buf);
  if (r.diffPixels === 0) { console.log(`ok       ${name}.png  (0 differing pixels; PNG bytes differ only in encoding)`); return; }
  await mkdir(actualDir, { recursive: true });
  await writeFile(join(actualDir, `${name}.png`), buf);
  if (r.sizeMismatch) {
    console.log(`CHANGED  ${name}.png  size ${r.sizeMismatch}`);
  } else {
    await mkdir(diffDir, { recursive: true });
    await writeFile(join(diffDir, `${name}.png`), r.diffPng);
    console.log(`CHANGED  ${name}.png  ${r.diffPixels} of ${r.total} pixels differ (${(100 * r.diffPixels / r.total).toFixed(4)}%); see _actual/ and _diff/`);
  }
  failed++;
}

await shot('desktop-1440', VIEWPORTS.desktop);
await shot('tablet-768', VIEWPORTS.tablet);
await shot('mobile-390', VIEWPORTS.mobile);
const openMenu = async (p) => { await p.click('.nav-menu'); await p.waitForSelector('.nav-menu[aria-expanded="true"]'); };
// Open-menu states: viewport only (keeps the repository small)
await shot('tablet-768-menu-open', VIEWPORTS.tablet, openMenu, false);
await shot('mobile-390-menu-open', VIEWPORTS.mobile, openMenu, false);
// App shell (Phase 2 A2): sidebar, icon rail and tab bar
await shot('app-home-1440', VIEWPORTS.desktop, null, true, '/home');
await shot('app-home-768', VIEWPORTS.tablet, null, true, '/home');
await shot('app-home-390', VIEWPORTS.mobile, null, false, '/home');

await browser.close();
server.stop();
if (failed) { console.error(`\n${failed} screenshot(s) differ from the baseline.`); process.exit(1); }
console.log('\nVisual regression: all screenshots match.');
