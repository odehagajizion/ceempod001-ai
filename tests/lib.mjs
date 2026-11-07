// Shared helpers for the checks. Dev dependencies only (playwright, axe, pixelmatch, pngjs).
//
// TARGET selects what is tested:
//   TARGET=next   (default) the Next.js app, served by `next start` (run `npm run build` first)
//   TARGET=legacy the Phase 0 static page in legacy/static-landing (the visual reference)
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const TARGET = process.env.TARGET || 'next';
if (!['next', 'legacy'].includes(TARGET)) throw new Error(`Unknown TARGET "${TARGET}" (use next or legacy)`);

async function waitForHttp(url, child, ms) {
  const until = Date.now() + ms;
  let exited = null;
  child.on('exit', (c) => { exited = c; });
  while (Date.now() < until) {
    if (exited !== null) throw new Error(`server exited with code ${exited}`);
    try { const r = await fetch(url); if (r.ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('server did not start within ' + ms + 'ms');
}

export async function startServer(port) {
  let child;
  if (TARGET === 'legacy') {
    child = spawn(process.execPath, ['server.mjs'], {
      cwd: join(root, 'legacy', 'static-landing'), env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'ignore', 'inherit'],
    });
  } else {
    if (!existsSync(join(root, '.next', 'BUILD_ID'))) throw new Error('No production build found. Run `npm run build` first.');
    const nextBin = join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
    child = spawn(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: root, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }, stdio: ['ignore', 'ignore', 'inherit'],
    });
  }
  const url = `http://localhost:${port}`;
  await waitForHttp(url, child, 30000);
  return { url, target: TARGET, stop: () => child.kill() };
}

// Fonts come from Google Fonts. Blocking them makes renders deterministic and offline-safe
// (system fallback fonts are used), so screenshots do not depend on network state.
export async function newPage(browser, viewport) {
  // An explicit context (rather than browser.newPage) is required by @axe-core/playwright.
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('close', () => { context.close().catch(() => {}); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  return page;
}

/** Load a page and wait until scripts have run (the Next.js menu needs hydration before it responds). */
export async function open(page, url) {
  await page.goto(url, { waitUntil: 'networkidle' });
}

export async function launch() { return chromium.launch(); }

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
};
