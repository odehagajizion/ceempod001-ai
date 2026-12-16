// K release readiness: the Content-Security-Policy and security headers, in a real browser, against the production
// build (`npm run build` first) and the local auth stand-in (tests/auth-stub.mjs). Never a hosted project.
//
// BROWSER=chromium|webkit|firefox (default chromium). An engine that is not installed is recorded as UNAVAILABLE,
// never as passed. Results: test-results/csp-<browser>.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as playwright from 'playwright';
import { VIEWPORTS, fillName, root, sessionCookie, startServer, testPassword, tickDeclarations, useTestSession } from './lib.mjs';

const ENGINE = process.env.BROWSER || 'chromium';
if (!['chromium', 'webkit', 'firefox'].includes(ENGINE)) throw new Error(`Unknown BROWSER "${ENGINE}"`);
const results = [];
const record = (id, ok, evidence = '') => {
  results.push({ id, status: ok ? 'pass' : 'fail', evidence });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${ENGINE}] ${id}${evidence ? `  ${evidence}` : ''}`);
};
const finish = (extra = {}) => {
  mkdirSync(join(root, 'test-results'), { recursive: true });
  writeFileSync(join(root, 'test-results', `csp-${ENGINE}.json`), JSON.stringify({ engine: ENGINE, ranAt: new Date().toISOString(), ...extra, results }, null, 2));
};

let browser;
try {
  browser = await playwright[ENGINE].launch();
} catch (e) {
  console.log(`UNAVAILABLE  [${ENGINE}] the browser is not installed here: ${String(e?.message).split('\n')[0]}`);
  finish({ unavailable: true });
  process.exit(0);
}

const SIGNED_OUT = ['/', '/sign-in', '/sign-up', '/forgot-password', '/legal', '/legal/terms'];
const SIGNED_IN = [
  '/home', '/learn', '/discover', '/pods', '/pods/new', '/inbox', '/community', '/profile', '/settings', '/settings/privacy',
  '/settings/security', '/settings/access-log', '/notices', '/help', '/onboarding', '/ventures/apply', '/ventures/applications',
  '/guild', '/design', '/design/guild', '/settings/legal', '/legal/accept',
];
const nonceOf = (csp) => /'nonce-([^']+)'/.exec(csp ?? '')?.[1] ?? null;

const server = await startServer(3110);
try {
  await useTestSession(browser, server);

  // Headers: every page response has a policy, with a fresh nonce each time.
  const head = async (p, cookie) => fetch(server.url + p, { headers: cookie ? { cookie } : {}, redirect: 'manual' });
  const a = await head('/sign-in');
  const b = await head('/sign-in');
  const csp = a.headers.get('content-security-policy') ?? '';
  record('H-1 a policy on every page response', !!csp && !!(await head('/', null)).headers.get('content-security-policy') && !!(await head('/home', sessionCookie())).headers.get('content-security-policy'), csp.slice(0, 120));
  record('H-2 a fresh nonce per request', !!nonceOf(csp) && nonceOf(csp) !== nonceOf(b.headers.get('content-security-policy')));
  record('H-3 scripts: nonce + strict-dynamic, no unsafe-inline/unsafe-eval',
    /script-src 'self' 'nonce-[^']+' 'strict-dynamic'(;|$)/.test(csp) && !/script-src[^;]*unsafe/.test(csp));
  record('H-4 the other headers', ['x-content-type-options', 'referrer-policy', 'x-frame-options', 'permissions-policy', 'cross-origin-opener-policy', 'strict-transport-security'].every((h) => a.headers.get(h)),
    ['permissions-policy', 'cross-origin-opener-policy'].map((h) => `${h}: ${a.headers.get(h)}`).join(' | '));

  // Browser: no violations on any page; every script carries the page's nonce.
  const pageIn = async (signedIn) => {
    const context = await browser.newContext({ viewport: VIEWPORTS.desktop, ...(signedIn ? { storageState: JSON.parse(JSON.stringify(await signedInState())) } : {}) });
    await context.addInitScript(() => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    const page = await context.newPage();
    page.__console = [];
    page.on('console', (m) => { if (/content.security.policy/i.test(m.text())) page.__console.push(m.text().slice(0, 200)); });
    return page;
  };
  let stateCache;
  const signedInState = async () => (stateCache ??= await (async () => {
    // Same shared session the app suite uses, read back from a signed-in context.
    const ctx = await browser.newContext();
    await ctx.addCookies(sessionCookie().split('; ').filter(Boolean).map((kv) => {
      const i = kv.indexOf('=');
      return { name: kv.slice(0, i), value: kv.slice(i + 1), url: server.url };
    }));
    const s = await ctx.storageState();
    await ctx.close();
    return s;
  })());

  const problems = [];
  const htmlProblems = [];
  const added = new Set();
  let checked = 0;
  for (const [paths, signedIn] of [[SIGNED_OUT, false], [SIGNED_IN, true]]) {
    for (const p of paths) {
      const page = await pageIn(signedIn);
      const res = await page.goto(server.url + p, { waitUntil: 'networkidle' });
      // A signed-in page that fell back to sign-in would pass every check below without being tested.
      if (signedIn && new URL(page.url()).pathname === '/sign-in') problems.push(`${p}: opened /sign-in, not signed in`);
      const pageNonce = nonceOf(res?.headers()['content-security-policy']);
      // Scripts in the server's HTML must carry this response's nonce. Scripts that those scripts add later
      // (Next.js chunks loaded on demand) are allowed by 'strict-dynamic' and carry no nonce of their own.
      const html = (await res?.text()) ?? '';
      const tags = html.match(/<script\b[^>]*>/gi) ?? [];
      const bad = tags.filter((t) => !t.includes(`nonce="${pageNonce}"`));
      if (!pageNonce || !tags.length || bad.length) htmlProblems.push(`${p}: ${bad.length} of ${tags.length} script tags without the nonce ${bad.slice(0, 1).join('')}`);
      const { violations, later } = await page.evaluate((n) => ({
        violations: window.__csp,
        later: [...document.scripts].filter((s) => s.nonce !== n).map((s) => (s.src ? new URL(s.src).pathname.replace(/[^/]+$/, '…') : 'inline')),
      }), pageNonce);
      later.forEach((s) => added.add(s));
      if (violations.length || page.__console.length) problems.push(`${p}: ${[...violations, ...page.__console].slice(0, 3).join(' | ')}`);
      checked++;
      await page.context().close();
    }
  }
  record(`B-1 no CSP violations on ${checked} pages (signed out and signed in)`, problems.length === 0, problems.slice(0, 6).join(' || '));
  record(`B-1b every script tag in the server's HTML carries that response's nonce (${checked} pages)`, htmlProblems.length === 0, htmlProblems.slice(0, 4).join(' || '));
  console.log(`INFO  [${ENGINE}] scripts added at run time by trusted scripts ('strict-dynamic'): ${[...added].join(', ') || 'none'}`);

  // Hydration and forms under the policy.
  const page = await pageIn(false);
  await page.goto(server.url + '/sign-in', { waitUntil: 'networkidle' });
  await page.click('button:has-text("Show password")');
  record('B-2 scripts run (hydration): "Show password" works', (await page.$eval('#auth-password', (e) => e.type)) === 'text');
  const email = `csp-${Date.now()}@example.test`;
  const pw = testPassword();
  server.stub.createUser(email, pw);
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', pw);
  await Promise.all([page.waitForURL('**/home', { timeout: 15000 }), page.click('button[type="submit"]')]);
  record('B-3 the sign-in form posts and signs in (form-action, server action)', new URL(page.url()).pathname === '/home');
  // WebKit does not send the app's Secure cookie over http (see signInAs in lib.mjs), so it uses the shared session.
  if (ENGINE === 'webkit') await page.context().addCookies((await signedInState()).cookies);
  await page.goto(server.url + '/settings/security', { waitUntil: 'networkidle' });
  const settled = new URL(page.url()).pathname;
  const v1 = await page.evaluate(() => window.__csp.length);
  record('B-4 signed-in navigation keeps working with no violations', v1 === 0 && page.__console.length === 0 && settled === '/settings/security', [settled, ...page.__console.slice(0, 2)].join(' | '));
  await page.context().close();

  // Sign-up with email confirmation on, as in production (the stand-in auto-confirms unless told otherwise).
  server.stub.setAutoConfirm(false);
  try {
    const up = await pageIn(false);
    await up.goto(server.url + '/sign-up?as=individual', { waitUntil: 'networkidle' });
    await up.fill('#auth-email', `csp-up-${Date.now()}@example.test`);
    await up.fill('#auth-password', testPassword());
    await fillName(up); // R1
    await tickDeclarations(up); // L2 (the test policy fixture is on for this server)
    await up.click('button[type="submit"]');
    await up.waitForSelector('main [role="status"]', { timeout: 15000 });
    record('B-5 the sign-up form posts (Check your email)', ((await up.textContent('main [role="status"]')) ?? '').includes('Check your email'));
    record('B-6 no violations during sign-up', (await up.evaluate(() => window.__csp.length)) === 0 && up.__console.length === 0);
    await up.context().close();
  } finally {
    server.stub.setAutoConfirm(true);
  }

  // The one data: image (MFA QR code) is allowed by img-src.
  const img = await pageIn(false);
  await img.goto(server.url + '/sign-in', { waitUntil: 'networkidle' });
  const dataOk = await img.evaluate(() => new Promise((resolve) => {
    const i = new Image();
    i.onload = () => resolve(true);
    i.onerror = () => resolve(false);
    i.src = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
  }));
  record('B-7 data: images load (the MFA QR code)', dataOk);
  await img.context().close();
} finally {
  await browser.close();
  server.stop();
}

finish();
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nCSP checks [${ENGINE}]: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures ? 1 : 0;
