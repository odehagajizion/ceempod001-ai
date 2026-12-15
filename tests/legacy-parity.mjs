// Landing-page parity: Phase 0 page (legacy, Google Fonts) vs the Next.js page (self-hosted fonts),
// rendered with REAL web fonts on both sides and compared pixel by pixel.
// Needs network access (the legacy page loads Google Fonts) and a production build (`npm run build`).
// Usage: node tests/legacy-parity.mjs
// Since the December 2026 landing integrity work the page differs from Phase 0 on purpose (sections removed, copy
// corrected), so this comparison is expected to report differences. Regressions are caught by tests/visual.mjs.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { chromium } from 'playwright';
import { root, VIEWPORTS } from './lib.mjs';

if (!existsSync(join(root, '.next', 'BUILD_ID'))) { console.error('Run `npm run build` first.'); process.exit(1); }
const legacy = spawn(process.execPath, ['server.mjs'], { cwd: join(root, 'legacy', 'static-landing'), env: { ...process.env, PORT: '3141' }, stdio: 'ignore' });
const next = spawn(process.execPath, [join(root, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', '3142'], { cwd: root, stdio: 'ignore' });
const up = async (url) => { for (let i = 0; i < 120; i++) { try { if ((await fetch(url)).ok) return; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); } throw new Error('server did not start: ' + url); };
await up('http://localhost:3141'); await up('http://localhost:3142');

const browser = await chromium.launch();
let failed = 0;
for (const [name, viewport] of Object.entries(VIEWPORTS)) {
  const shots = [];
  for (const [label, url] of [['legacy', 'http://localhost:3141'], ['next', 'http://localhost:3142']]) {
    const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const external = [];
    page.on('request', (r) => { if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) external.push(r.url()); });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const fonts = await page.evaluate(() => [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')))].sort().join(', '));
    shots.push({ label, png: PNG.sync.read(await page.screenshot({ fullPage: true, animations: 'disabled' })), fonts, external: external.length });
    await ctx.close();
  }
  const [a, b] = shots;
  const same = a.png.width === b.png.width && a.png.height === b.png.height;
  const diff = same ? pixelmatch(a.png.data, b.png.data, null, a.png.width, a.png.height, { threshold: 0 }) : -1;
  const ok = same && diff === 0 && a.fonts === b.fonts && a.fonts.includes('Inter') && b.external === 0;
  if (!ok) failed++;
  console.log(`${ok ? 'ok     ' : 'DIFFERS'} ${name} ${a.png.width}x${a.png.height}${same ? '' : ` vs ${b.png.width}x${b.png.height}`}: ${diff < 0 ? 'size differs' : diff + ' differing pixels'} | fonts legacy=[${a.fonts}] next=[${b.fonts}] | Google font requests: legacy=${a.external} next=${b.external}`);
}
await browser.close(); legacy.kill(); next.kill();
if (failed) { console.error(`\n${failed} viewport(s) differ.`); process.exit(1); }
console.log('\nLegacy parity: identical with real fonts; the Next.js page makes no Google Fonts requests.');
