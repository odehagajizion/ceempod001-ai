// Shared helpers for the Phase 0 checks. Only dependency: playwright (devDependency).
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export async function startServer(port) {
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: root, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error('server did not start')), 8000);
    child.stdout.on('data', (d) => { if (String(d).includes('http://')) { clearTimeout(t); ok(); } });
    child.on('exit', (c) => fail(new Error('server exited ' + c)));
  });
  return { url: `http://localhost:${port}`, stop: () => child.kill() };
}

// Fonts come from Google Fonts. Blocking them makes renders deterministic and offline-safe
// (system fallback fonts are used), so screenshots do not depend on network state.
export async function newPage(browser, viewport) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  return page;
}

export async function launch() { return chromium.launch(); }

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
};
