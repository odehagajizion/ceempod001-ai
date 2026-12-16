// Shared helpers for the checks. Dev dependencies only (playwright, axe, pixelmatch, pngjs).
//
// TARGET selects what is tested:
//   TARGET=next   (default) the Next.js app, served by `next start` (run `npm run build` first)
//   TARGET=legacy the Phase 0 static page in legacy/static-landing (the visual reference)
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { startAuthStub } from './auth-stub.mjs';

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

/**
 * Starts the app. For the Next.js target it also starts the local auth stand-in (tests/auth-stub.mjs) and
 * points the server at it. SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SITE_URL and AUTH_CLIENT_IP_HEADER are
 * always overwritten, so a value in the developer's shell can never send test traffic to a hosted project.
 * `auth: false` starts the app with no auth service configured. The key below is a made-up value accepted
 * only by the stand-in. `siteUrl` replaces SITE_URL (e.g. '' or an unsafe value, to test that the app
 * then fails closed). The visitor-address header is x-real-ip, which the browser never sends, so only the
 * checks that set it are limited per address.
 * `policies`: 'fixture' (default) switches on the TEST-ONLY policy publication (lib/legal/test-fixture.ts), so sign-up
 * and the L2 declarations can be exercised; it is honoured only because SUPABASE_URL here is a loopback address.
 * `env` adds settings for one suite (R1: GOOGLE_SIGN_IN, TURNSTILE_SITE_KEY, REGISTRATION_SECRET).
 * 'real' runs with the real registry, where nothing is published and sign-up is closed (fail closed).
 */
export async function startServer(port, { auth = true, stub: stubOptions, siteUrl, policies = 'fixture', env: extra = {} } = {}) {
  let child;
  let stub = null;
  if (TARGET === 'legacy') {
    child = spawn(process.execPath, ['server.mjs'], {
      cwd: join(root, 'legacy', 'static-landing'), env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'ignore', 'inherit'],
    });
  } else {
    if (!existsSync(join(root, '.next', 'BUILD_ID'))) throw new Error('No production build found. Run `npm run build` first.');
    const nextBin = join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
    stub = auth ? await startAuthStub(stubOptions) : null;
    if (stub && !/^http:\/\/127\.0\.0\.1:\d+$/.test(stub.url)) throw new Error('auth stand-in must be on 127.0.0.1');
    const env = {
      ...process.env, NEXT_TELEMETRY_DISABLED: '1',
      SUPABASE_URL: stub ? stub.url : '', SUPABASE_PUBLISHABLE_KEY: stub ? 'sb_publishable_local_test_stand_in' : '',
      SITE_URL: siteUrl ?? `http://localhost:${port}`, AUTH_CLIENT_IP_HEADER: 'x-real-ip',
      CEEMPOD_TEST_POLICY_FIXTURE: policies === 'fixture' ? 'on' : '',
      GOOGLE_SIGN_IN: '', TURNSTILE_SITE_KEY: '', REGISTRATION_SECRET: 'local-test-only-registration-secret-0000',
      ...extra,
    };
    child = spawn(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'],
    });
  }
  const url = `http://localhost:${port}`;
  await waitForHttp(url, child, 30000);
  return { url, target: TARGET, stub, stop: () => { child.kill(); stub?.stop(); } };
}

// Fonts come from Google Fonts. Blocking them makes renders deterministic and offline-safe
// (system fallback fonts are used), so screenshots do not depend on network state.
/** The name each sign-up form needs (R1). Organisation forms are filled in by their own suite. */
export async function fillName(page) {
  const name = await page.$('#reg-fullName');
  if (name && !(await name.inputValue())) await name.fill('Ada Example');
}

/** Ticks the three L2 sign-up declarations, when the page shows them (test fixture on). */
export async function tickDeclarations(page) {
  for (const name of ['declare_age', 'declare_terms', 'declare_privacy']) {
    const box = await page.$(`input[name="${name}"]`);
    if (box && !(await box.isChecked())) await box.check();
  }
}

export async function newPage(browser, viewport, { signedIn = true, storageState } = {}) {
  // An explicit context (rather than browser.newPage) is required by @axe-core/playwright.
  // Pages are signed in to the shared test account by default (see useTestSession); pass signedIn: false
  // for a visitor with no session.
  const state = storageState ?? (signedIn ? sharedSession : undefined);
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', ...(state ? { storageState: state } : {}) });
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

/** A password for a test account: random for every run, never stored in the repository. */
export const testPassword = () => 'T-' + randomBytes(12).toString('base64url');

const isWebKit = (browser) => browser.browserType().name() === 'webkit';

/**
 * Creates an account in the auth stand-in and signs in to it through the real sign-in form, so the session
 * cookies are the ones the app itself set. Returns the browser storage state for that session.
 *
 * WebKit never sends a Secure cookie over http, not even to localhost (Chromium does), and these checks run on
 * http://localhost. So for WebKit the same form is used in Chromium, and only the test's copy of that cookie loses its
 * Secure flag. The app still sets it Secure: tests/app.mjs checks that. On https, WebKit needs none of this.
 */
export async function signInAs(browser, server, email, password = testPassword(), userOptions) {
  server.stub.createUser(email, password, userOptions);
  const signer = isWebKit(browser) ? await chromium.launch() : browser;
  const page = await newPage(signer, VIEWPORTS.desktop, { signedIn: false });
  await page.goto(server.url + '/sign-in', { waitUntil: 'networkidle' });
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', password);
  await Promise.all([page.waitForURL('**/home'), page.click('button[type="submit"]')]);
  const state = await page.context().storageState();
  await page.close();
  if (signer !== browser) {
    await signer.close();
    state.cookies = state.cookies.map((c) => ({ ...c, secure: false }));
  }
  if (!state.cookies.some((c) => /^sb-.+-auth-token/.test(c.name))) throw new Error(`no session cookie after signing in as ${email}`);
  return { state, email, password };
}

let sharedSession;
/** Signs in the shared account that newPage uses by default. Call once after startServer and launch. */
export async function useTestSession(browser, server) {
  if (!server.stub) return null;
  const s = await signInAs(browser, server, 'member@example.test');
  sharedSession = s.state;
  return s;
}

/** The shared session as a Cookie header, for plain fetch() checks of protected pages. */
export const sessionCookie = () => (sharedSession?.cookies ?? []).map((c) => `${c.name}=${c.value}`).join('; ');

/** Auth pages are for visitors without a session (a signed-in visitor is redirected away from them). */
const AUTH_PAGES = ['/sign-in', '/sign-up', '/forgot-password'];
export const isAuthPage = (path) => AUTH_PAGES.includes(path.split('?')[0]);
/** A page for `path`: signed out for the auth pages, signed in for everything else. */
export const pageFor = (browser, viewport, path) => newPage(browser, viewport, { signedIn: !isAuthPage(path) });
