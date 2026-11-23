// K release readiness: a performance baseline (Chromium), against the production build and the local auth stand-in.
// Five cold loads per page (a new browser context each time); medians of time to first byte, First Contentful
// Paint, Largest Contentful Paint, Cumulative Layout Shift, JavaScript and total bytes transferred, and requests.
// Measured on this machine and its local server: compare runs with each other, not with field data.
// Results: test-results/perf-<LABEL>.json (LABEL defaults to "current").
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { VIEWPORTS, root, sessionCookie, startServer, useTestSession } from './lib.mjs';

const LABEL = process.env.LABEL || 'current';
const RUNS = Number(process.env.RUNS || 5);
const PAGES = [
  ['/', false], ['/sign-in', false], ['/home', true], ['/learn', true], ['/discover', true],
  ['/pods', true], ['/inbox', true], ['/ventures/apply', true], ['/settings/security', true],
];
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

const browser = await chromium.launch();
const server = await startServer(3112);
const out = [];
try {
  await useTestSession(browser, server);
  const ctx0 = await browser.newContext();
  await ctx0.addCookies(sessionCookie().split('; ').filter(Boolean).map((kv) => ({ name: kv.slice(0, kv.indexOf('=')), value: kv.slice(kv.indexOf('=') + 1), url: server.url })));
  const state = await ctx0.storageState();
  await ctx0.close();
  // One warm-up load per page, so the server's first-compile cost is not counted.
  for (const [p, signedIn] of PAGES) {
    const c = await browser.newContext(signedIn ? { storageState: state } : {});
    await (await c.newPage()).goto(server.url + p, { waitUntil: 'networkidle' });
    await c.close();
  }
  for (const [p, signedIn] of PAGES) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const c = await browser.newContext({ viewport: VIEWPORTS.desktop, ...(signedIn ? { storageState: state } : {}) });
      await c.addInitScript(() => {
        window.__lcp = 0;
        window.__cls = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
      });
      const page = await c.newPage();
      await page.goto(server.url + p, { waitUntil: 'networkidle' });
      await page.waitForTimeout(300);
      runs.push(await page.evaluate(() => {
        const nav = performance.getEntriesByType('navigation')[0];
        const res = performance.getEntriesByType('resource');
        const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
        const js = res.filter((r) => r.initiatorType === 'script' || r.name.endsWith('.js')).reduce((a, r) => a + r.transferSize, 0);
        return {
          ttfb: nav.responseStart - nav.requestStart,
          fcp,
          lcp: window.__lcp,
          cls: window.__cls,
          jsKb: js / 1024,
          totalKb: (res.reduce((a, r) => a + r.transferSize, 0) + nav.transferSize) / 1024,
          requests: res.length + 1,
        };
      }));
      await c.close();
    }
    const m = Object.fromEntries(Object.keys(runs[0]).map((k) => [k, median(runs.map((r) => r[k]))]));
    out.push({ page: p, ...m });
    console.log(`${p.padEnd(20)} ttfb ${m.ttfb.toFixed(0).padStart(4)} ms  fcp ${m.fcp.toFixed(0).padStart(4)} ms  lcp ${m.lcp.toFixed(0).padStart(4)} ms  cls ${m.cls.toFixed(3)}  js ${m.jsKb.toFixed(0).padStart(4)} KB  total ${m.totalKb.toFixed(0).padStart(4)} KB  req ${m.requests}`);
  }
} finally {
  await browser.close();
  server.stop();
}
mkdirSync(join(root, 'test-results'), { recursive: true });
writeFileSync(join(root, 'test-results', `perf-${LABEL}.json`), JSON.stringify({ label: LABEL, runs: RUNS, ranAt: new Date().toISOString(), pages: out }, null, 2));
