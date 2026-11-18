// Application shell and design-system checks (Phase 2, batches A1–A3). Runs against the Next.js build.
// Usage: npm run build && node tests/app.mjs
import AxeBuilder from '@axe-core/playwright';
import { request as httpRequest } from 'node:http';
import { startServer, newPage, pageFor, launch, open, useTestSession, sessionCookie, signInAs, testPassword, VIEWPORTS, TARGET } from './lib.mjs';

if (TARGET !== 'next') { console.log('tests/app.mjs applies to the Next.js app only (TARGET=next).'); process.exit(0); }

const results = []; let failures = 0;
const pass = (n, d = '') => results.push(['PASS', n, d]);
const fail = (n, d = '') => { failures++; results.push(['FAIL', n, d]); };
const check = (ok, n, d = '') => (ok ? pass(n, d) : fail(n, d));
async function section(name, fn) { try { await fn(); } catch (e) { fail(`${name} (step could not complete)`, String(e.message).split('\n')[0]); } }

const server = await startServer(3103);
const browser = await launch();
const url = (p) => server.url + p;
// Batch C1: app pages need a session. Pages are signed in to a test account in the local auth stand-in
// (tests/auth-stub.mjs) unless a check says otherwise; plain fetch() checks send the same session cookie.
const member = await useTestSession(browser, server);
const authedFetch = (p, init = {}) => fetch(url(p), { ...init, headers: { cookie: sessionCookie(), ...init.headers } });

// ---------- 1. Navigation: exactly the five approved destinations
await section('nav', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  await open(page, url('/home'));
  const nav = await page.$$eval('nav[aria-label="Main"] a', (as) => as.map((a) => ({ text: a.textContent.trim(), current: a.getAttribute('aria-current') })));
  const labels = nav.map((n) => n.text);
  check(JSON.stringify(labels) === JSON.stringify(['Home', 'Learn', 'Discover', 'My Pods', 'Inbox']), 'nav shows exactly Home, Learn, Discover, My Pods, Inbox (in order)', labels.join(', '));
  check(nav.filter((n) => n.current === 'page').map((n) => n.text).join() === 'Home', 'aria-current="page" marks Home on /home');
  const all = await page.$$eval('a', (as) => as.map((a) => a.textContent.trim()));
  check(!all.some((t) => /community/i.test(t)), 'Community is not linked anywhere in the shell (deferred)');
  check(!all.some((t) => /guild/i.test(t)), 'Guild entry hidden for a viewer with no Guild role');
  await open(page, url('/pods'));
  const cur = await page.$eval('nav[aria-label="Main"] a[aria-current="page"]', (a) => a.textContent.trim());
  check(cur === 'My Pods', 'aria-current follows the route (/pods → My Pods)', cur);
  await page.close();
});

// ---------- 2. Redirects from Phase 1 paths
await section('redirects', async () => {
  for (const [from, to] of [['/dashboard', '/home'], ['/capability', '/learn'], ['/ventures', '/pods']]) {
    const r = await fetch(url(from), { redirect: 'manual' });
    check(r.status === 308 && r.headers.get('location') === to, `${from} redirects permanently (308) to ${to}`, `${r.status} ${r.headers.get('location')}`);
  }
});

// ---------- 3. Responsive shell: sidebar / icon rail / tab bar, no overflow
await section('responsive', async () => {
  const expectations = { desktop: 'sidebar', tablet: 'rail', mobile: 'tabbar' };
  for (const [name, vp] of Object.entries(VIEWPORTS)) {
    const page = await newPage(browser, vp);
    await open(page, url('/home'));
    const m = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Main"]').getBoundingClientRect();
      const label = getComputedStyle(document.querySelector('nav[aria-label="Main"] a span')).display;
      return { w: nav.width, h: nav.height, bottom: nav.bottom, top: nav.top, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth, label };
    });
    const kind = m.bottom >= m.ih - 1 && m.top > m.ih / 2 ? 'tabbar' : m.w <= 100 ? 'rail' : m.w >= 200 ? 'sidebar' : 'unknown';
    check(kind === expectations[name], `${name} (${vp.width}px) shows the ${expectations[name]}`, `measured ${kind}, nav ${Math.round(m.w)}x${Math.round(m.h)}`);
    check(m.label !== 'none', `${name}: nav labels are visible (never icon-only)`);
    check(m.sw <= m.iw, `${name}: no horizontal overflow on /home`, `scrollWidth ${m.sw}`);
    await page.close();
  }
  for (const w of [320, 360, 599, 600, 1023, 1024]) {
    const page = await newPage(browser, { width: w, height: 800 });
    for (const p of ['/home', '/design', '/settings/privacy']) {
      await open(page, url(p));
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      check(sw <= w, `no horizontal overflow on ${p} at ${w}px`, `scrollWidth ${sw}`);
    }
    await page.close();
  }
});

// ---------- 4. Account menu (disclosure)
await section('account menu', async () => {
  const page = await newPage(browser, VIEWPORTS.mobile); page.setDefaultTimeout(4000);
  await open(page, url('/home'));
  const btn = page.locator('button[aria-controls]', { hasText: 'Account' }).or(page.locator('header button[aria-expanded]'));
  check((await btn.getAttribute('aria-expanded')) === 'false', 'account menu closed by default');
  await btn.click();
  const links = await page.$$eval('header [id] a', (as) => as.filter((a) => a.offsetParent).map((a) => a.textContent.trim()));
  check((await btn.getAttribute('aria-expanded')) === 'true' && links.join('|') === 'Profile|Settings|Privacy settings|Security|Access log|Notices|Help and support', 'opens with Profile, Settings, Privacy settings, Security, Access log, Notices, Help and support', links.join(', '));
  await page.keyboard.press('Escape');
  const focusedIsButton = await page.evaluate(() => document.activeElement?.getAttribute('aria-expanded') === 'false');
  check(focusedIsButton, 'Escape closes the menu and returns focus to its button');
  await btn.click();
  await page.click('header a[href="/settings/privacy"]');
  await page.waitForURL('**/settings/privacy');
  check((await btn.getAttribute('aria-expanded')) === 'false', 'choosing a link navigates and closes the menu');
  await page.close();
});

// ---------- 5. Touch targets: interactive controls at least 44 px (handoff §8.9)
await section('targets', async () => {
  const pages = ['/home', '/design', '/settings/privacy', '/sign-in', '/sign-up', '/onboarding', '/design/dashboard', '/discover', '/pods', '/pods/new', '/pods/design-pod-1', '/pods/plan', '/pods/design-pod-1/project', '/ventures/apply', '/ventures/applications', '/guild', '/design/guild', '/profile', '/settings', '/settings/notifications', '/settings/access-log', '/notices', '/inbox', '/help', '/design/states', '/this-route-does-not-exist'];
  for (const [p, vp] of pages.flatMap((p) => [[p, VIEWPORTS.desktop], [p, VIEWPORTS.mobile]])) {
    const page = await pageFor(browser, vp, p);
    await open(page, url(p));
    const small = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('a[href], button, input, select, textarea, [role="tab"]')) {
        if (el.closest('.cp-visually-hidden') || !el.offsetParent) continue;
        if (el.matches('input[type="checkbox"], input[type="radio"]')) {
          // Native boxes are small; the whole row (label) is the target and must be 44 px tall.
          const row = el.parentElement.getBoundingClientRect();
          if (row.height < 44) out.push(`row of ${el.id} ${Math.round(row.height)}px`);
          continue;
        }
        // Inline exemption only for a link inside a sentence: its block must contain other text.
        // A link that is the whole content of its paragraph is a standalone control and must meet 44 px.
        if (el.matches('a')) {
          const block = el.closest('p, li, dd');
          if (block && block.textContent.trim() !== el.textContent.trim()) continue;
        }
        if (el.getAttribute('href')?.startsWith('#') && el.className.includes('skip')) continue; // skip link (off-screen until focused)
        const r = el.getBoundingClientRect();
        if (r.height < 44 || r.width < 44) out.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 24)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      return out;
    });
    check(small.length === 0, `all controls and standalone links ≥44 px on ${p} @${vp.width}`, small.slice(0, 6).join(' | '));
    await page.close();
  }
});

// ---------- 5b. Skip links appear on focus; preview notice visible at every size
await section('skip and notice', async () => {
  for (const p of ['/design', '/home', '/sign-in']) {
    const page = await pageFor(browser, VIEWPORTS.desktop, p);
    await open(page, url(p));
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => { const a = document.activeElement; const b = a.getBoundingClientRect(); return { text: a.textContent.trim(), w: b.width, h: b.height, top: b.top }; });
    check(r.text === 'Skip to main content' && r.w > 40 && r.h > 20 && r.top >= 0, `${p}: skip link is the first stop and visible when focused`, `${Math.round(r.w)}x${Math.round(r.h)} at top ${Math.round(r.top)}`);
    await page.close();
  }
  for (const [name, vp] of Object.entries(VIEWPORTS)) {
    const page = await newPage(browser, vp);
    await open(page, url('/home'));
    const shown = await page.evaluate(() => [...document.querySelectorAll('p')].filter((p) => p.textContent.includes('saved data are not connected yet') && p.offsetParent && p.getBoundingClientRect().height > 0).length);
    check(shown === 1, `${name}: exactly one "not connected yet" preview notice is visible`, `${shown} visible`);
    await page.close();
  }
});

// ---------- 6. Keyboard behaviour of dialogs, sheet, confirmation, tabs, consequential action
await section('keyboard', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop); page.setDefaultTimeout(4000);
  await open(page, url('/design'));
  const active = () => page.evaluate(() => ({ text: document.activeElement?.textContent?.trim(), inDialog: !!document.activeElement?.closest('dialog[open]'), role: document.activeElement?.getAttribute('role') }));

  await page.getByRole('button', { name: 'Open dialog' }).focus();
  await page.keyboard.press('Enter');
  const a1 = await active();
  check(a1.inDialog, 'dialog: Enter opens it and focus moves inside');
  await page.keyboard.press('Escape');
  const a2 = await active();
  check(!(await page.$('dialog[open]')) && a2.text === 'Open dialog', 'dialog: Escape closes and focus returns to the opener', a2.text);

  await page.getByRole('button', { name: 'Open confirmation' }).click();
  const a3 = await active();
  check(a3.inDialog && a3.text === 'Cancel', 'confirmation: Cancel is focused first (Enter cannot confirm by accident)', a3.text);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Open filter sheet' }).click();
  const sheetOpen = !!(await page.$('dialog[open]'));
  await page.keyboard.press('Escape');
  check(sheetOpen && !(await page.$('dialog[open]')), 'sheet: opens and closes with Escape');

  const firstTab = page.getByRole('tab').first();
  await firstTab.focus();
  await page.keyboard.press('ArrowRight');
  const t1 = await active();
  await page.keyboard.press('End');
  const t2 = await active();
  check(t1.role === 'tab' && t1.text === 'Skills' && t2.text === 'Work', 'tabs: ArrowRight and End move and select', `${t1.text}, ${t2.text}`);
  const selected = await page.$eval('[role="tab"][aria-selected="true"]', (t) => t.textContent.trim());
  check(selected === 'Work', 'tabs: the focused tab is selected');

  await page.getByRole('button', { name: 'Send removal notice' }).click();
  const a4 = await active();
  check(a4.text === 'Cancel', 'consequential action: confirmation opens with Cancel focused', a4.text);
  await page.getByRole('button', { name: 'Send notice' }).click();
  await page.waitForSelector('text=Notice sent');
  await page.waitForFunction(() => [...document.querySelectorAll('[role="status"][aria-live="polite"]')].some((r) => r.textContent.includes('Notice sent')));
  check(true, 'consequential action: visible status "Notice sent" and screen-reader announcement after confirming');
  await page.close();
});

// ---------- 7. axe (WCAG 2.0/2.1/2.2 A + AA)
const axeRun = async (p, vp, label) => {
  const page = await pageFor(browser, vp, p);
  await open(page, url(p));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  await page.close();
  const v = r.violations;
  check(v.length === 0, `axe ${label}: no violations`, v.map((x) => `${x.id} (${x.impact}, ${x.nodes.length})`).join(', '));
};
for (const [p, label] of [['/home', '/home'], ['/design', '/design'], ['/settings/access-log', '/settings/access-log'], ['/onboarding', '/onboarding'], ['/sign-up', '/sign-up'], ['/design/dashboard', '/design/dashboard'], ['/discover', '/discover'], ['/pods', '/pods'], ['/pods/new', '/pods/new'], ['/pods/design-pod-1', '/pods/[podId]'], ['/pods/plan', '/pods/plan'], ['/pods/design-pod-1/project', '/pods/[podId]/project'], ['/ventures/apply', '/ventures/apply'], ['/ventures/applications', '/ventures/applications'], ['/guild', '/guild'], ['/design/guild', '/design/guild'], ['/profile', '/profile'], ['/settings', '/settings'], ['/settings/privacy', '/settings/privacy'], ['/settings/notifications', '/settings/notifications'], ['/inbox', '/inbox'], ['/help', '/help'], ['/notices', '/notices'], ['/design/states', '/design/states']]) {
  await section(`axe ${p}`, () => axeRun(p, VIEWPORTS.desktop, `${label} @1440`));
  await section(`axe ${p} mobile`, () => axeRun(p, VIEWPORTS.mobile, `${label} @390`));
}
await section('axe /home tablet', () => axeRun('/home', VIEWPORTS.tablet, '/home @768'));

// ---------- 7b. UI-1A journeys: one sign-in/sign-up experience, onboarding, dashboard states.
// Accounts and data are not connected yet, so every journey must work in the browser and send nothing.
const trackWrites = (page) => {
  const writes = [];
  page.on('request', (r) => { if (r.method() !== 'GET') writes.push(`${r.method()} ${r.url()}`); });
  return writes;
};

// ---------- 7a. C1: real authentication, against the local auth stand-in (tests/auth-stub.mjs).
// The stand-in implements the Supabase Auth HTTP API on 127.0.0.1; it is not Supabase itself.
const visitorPage = (vp = VIEWPORTS.desktop) => newPage(browser, vp, { signedIn: false });
const authCookies = async (page) => (await page.context().cookies()).filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name));
// Requests from the browser to the auth service. Opening the link in an email (/auth/v1/verify) is the one
// expected visit: it is the person clicking the link, exactly as with Supabase Auth.
const stubFromBrowser = (page) => {
  const hits = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.origin === server.stub.url && u.pathname !== '/auth/v1/verify') hits.push(r.url()); });
  return hits;
};
const signInWith = async (page, email, password) => {
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', password);
  // Wait for the server's answer (the action POST) and for the form to settle, never for a fixed time.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).origin === new URL(page.url()).origin),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForFunction(() => !document.querySelector('form[aria-busy="true"]'));
};
const rand = () => Math.random().toString(36).slice(2, 10);
/** Focus moves after the re-render (an effect); wait up to 3 s for it, never skip the check. */
const focusMovesTo = (page, id) => page.waitForFunction((x) => document.activeElement?.id === x, id, { timeout: 3000 }).then(() => true, () => false);
const unescape = (v) => v.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The hidden fields of the first form in `html` (the action's id and state), as a no-JavaScript browser sends them. */
const formFields = (html) => {
  const form = html.slice(html.indexOf('<form'), html.indexOf('</form>'));
  return [...form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?/g)].map(([, n, v]) => [n, unescape(v ?? '')]);
};
/**
 * Submits a page's form directly, without a browser, so a check can send headers a browser never would
 * (a forged Origin or Host, a visitor address). `fields` come from formFields(); `headers` override.
 */
const postForm = async (path, hidden, values, headers = {}) => {
  const body = new FormData();
  for (const [n, v] of hidden) body.append(n, v);
  for (const [n, v] of Object.entries(values)) body.append(n, v);
  return fetch(url(path), { method: 'POST', body, redirect: 'manual', headers: { origin: server.url, ...headers } });
};
const pageForm = async (path, init) => formFields(await (await fetch(url(path), init)).text());
/** GET with headers sent exactly as given: fetch() silently replaces a forged Host header, node:http does not. */
const rawGet = (base, path, headers) => new Promise((resolve, reject) => {
  const req = httpRequest({ host: '127.0.0.1', port: new URL(base).port, path, headers }, (res) => {
    res.resume();
    resolve({ status: res.statusCode, location: res.headers.location ?? '' });
  });
  req.on('error', reject);
  req.end();
});
const FORGED_HOSTS = [['Host', { host: 'evil.example' }], ['X-Forwarded-Host', { 'x-forwarded-host': 'evil.example' }], ['Host and X-Forwarded-Host', { host: 'evil.example', 'x-forwarded-host': 'evil.example' }]];

await section('c1 sign-up, sign-out and sign-in', async () => {
  const page = await visitorPage();
  const direct = stubFromBrowser(page);
  const email = `new-${rand()}@example.test`;
  const password = testPassword();
  await open(page, url('/sign-up'));
  check(!(await page.$('[data-backend-notice]')), 'with the auth service configured, sign-up no longer says accounts are closed');
  check((await page.textContent('main')).includes('Minimum age') && (await page.textContent('main')).includes('no age check is made'), 'age rules are a marked placeholder only: no age check is built');
  // Email confirmation on (Supabase's default, required for launch): the link in the email finishes sign-up.
  server.stub.setAutoConfirm(false);
  let checkEmail;
  let confirmLink;
  try {
    await signInWith(page, email, password);
    checkEmail = (await page.textContent('main [role="status"]'))?.trim();
    confirmLink = server.stub.mailTo(email);
    check(checkEmail?.startsWith('Check your email') && !!confirmLink, 'sign-up asks you to confirm your email and sends a link', checkEmail);
    const back = confirmLink && new URL(new URL(confirmLink).searchParams.get('redirect_to') || '/', 'http://x');
    check(back?.origin === server.url && back.pathname === '/auth/callback' && back.searchParams.get('next') === '/onboarding', 'the confirmation link returns to this site (SITE_URL)', back?.toString());
    const other = await visitorPage();
    await open(other, url('/sign-up'));
    await signInWith(other, email, testPassword());
    check((await other.textContent('main [role="status"]'))?.trim() === checkEmail && server.stub.mailTo(email) === confirmLink, 'signing up with a used address gets exactly the same answer, and no email', await other.textContent('main'));
    server.stub.setAutoConfirm(true);
    await open(other, url('/sign-up'));
    await signInWith(other, email, testPassword());
    check((await other.textContent('main [role="status"]'))?.trim() === checkEmail && !(await other.$('main [role="alert"]')), 'with email confirmation off, a used address still gets no error message (full neutrality needs confirmation on)', await other.textContent('main'));
    await other.close();
  } finally { server.stub.setAutoConfirm(true); }
  await open(page, confirmLink);
  await page.waitForURL('**/onboarding');
  check((await page.textContent('h1'))?.trim() === 'Welcome to Ceempod', 'the confirmation link signs you in and continues to onboarding');
  const [cookie] = await authCookies(page);
  check(!!cookie && cookie.httpOnly && cookie.secure && cookie.sameSite === 'Lax', 'the session cookie is HttpOnly, Secure and SameSite=Lax', cookie ? `${cookie.name} httpOnly=${cookie.httpOnly} secure=${cookie.secure} ${cookie.sameSite}` : 'none');
  check(!(await page.evaluate(() => document.cookie)).includes('auth-token'), 'page scripts cannot read the session');
  await open(page, url('/home'));
  await page.click('button:has-text("Account")');
  check((await page.textContent('header [id] p'))?.includes(`Signed in as ${email}`), 'the account menu shows who is signed in');
  await Promise.all([page.waitForURL('**/sign-in?reason=signed-out'), page.click('button:has-text("Sign out")')]);
  check((await page.textContent('[role="status"]'))?.includes('You have signed out.') && (await authCookies(page)).length === 0, 'Sign out ends the session, clears the cookie and says so');
  await open(page, url('/home'));
  check(new URL(page.url()).pathname === '/sign-in' && new URL(page.url()).searchParams.get('next') === '/home', 'after signing out, Home asks you to sign in again');

  await signInWith(page, email, 'not-the-password-123');
  const wrong = (await page.textContent('main [role="alert"]'))?.trim();
  check(wrong === 'That email address and password do not match an account. Check them and try again.', 'a wrong password gets one generic message', wrong);
  check((await page.inputValue('#auth-email')) === email && (await page.inputValue('#auth-password')) === '', 'after a failed attempt the email is kept and the password is cleared');
  check((await page.evaluate(() => (document.activeElement?.closest('main') ? document.activeElement.getAttribute('role') : null))) === 'alert', 'the error message receives focus');
  await signInWith(page, `nobody-${rand()}@example.test`, 'any-password-123');
  check((await page.textContent('main [role="alert"]'))?.trim() === wrong, 'an unknown address gets the same message (accounts cannot be discovered)');
  check(!(await page.textContent('main')).includes('Invalid login credentials'), 'the auth service’s own error text is never shown');
  await signInWith(page, `limited-${rand()}@example.test`, 'any-password-123');
  check((await page.textContent('main [role="alert"]'))?.includes('Too many attempts'), 'when the auth service itself rate-limits, the person is told to wait');

  await open(page, url('/sign-in?next=%2Fsettings%2Fprivacy'));
  await signInWith(page, email, password);
  await page.waitForURL('**/settings/privacy');
  check(true, 'signing in continues to the page that asked for it (?next=)');
  await open(page, url('/sign-up'));
  check(new URL(page.url()).pathname === '/home', 'a signed-in visitor to sign-up is sent to Home');
  check(direct.length === 0, 'the browser never talks to the auth service directly: every call is made by the server', direct.slice(0, 2).join(', '));
  check(!page.url().includes(password), 'the password never appears in a URL');
  await page.close();
});

await section('c1 redirects are same-site only', async () => {
  const s = await signInAs(browser, server, `next-${rand()}@example.test`);
  for (const evil of ['https://evil.example/x', '//evil.example/x', '/\\evil.example', '/%5Cevil.example', 'javascript:alert(1)', '/sign-in', '/auth/callback']) {
    const page = await visitorPage();
    await open(page, url('/sign-in?next=' + encodeURIComponent(evil)));
    await signInWith(page, s.email, s.password);
    await page.waitForURL((u) => u.pathname !== '/sign-in');
    const u = new URL(page.url());
    check(u.origin === server.url && u.pathname === '/home', `next=${evil} is ignored: Home on this site`, page.url());
    await page.close();
  }
});

await section('c1 protected routes', async () => {
  const prefixes = ['/home', '/learn', '/discover', '/pods', '/pods/design-pod-1/project', '/inbox', '/community', '/ventures/apply', '/guild', '/profile', '/settings/privacy', '/notices', '/help', '/onboarding'];
  const bad = [];
  for (const p of prefixes) {
    const r = await fetch(url(p), { redirect: 'manual' });
    const loc = new URL(r.headers.get('location') || '/', server.url);
    if (r.status !== 307 || loc.pathname !== '/sign-in' || loc.searchParams.get('next') !== p) bad.push(`${p}: ${r.status} ${r.headers.get('location')}`);
  }
  check(bad.length === 0, `signed out: all ${prefixes.length} app, account, Guild and onboarding paths redirect to sign-in with next=`, bad.join(' | '));
  for (const p of ['/', '/sign-in', '/sign-up', '/forgot-password', '/reset-password']) {
    const r = await fetch(url(p), { redirect: 'manual' });
    check(r.status === 200, `${p} stays public`, String(r.status));
  }
  const forged = await fetch(url('/home'), { redirect: 'manual', headers: { cookie: 'sb-127-auth-token=base64-eyJhY2Nlc3NfdG9rZW4iOiJ4In0' } });
  const fl = new URL(forged.headers.get('location') || '/', server.url);
  check(forged.status === 307 && fl.pathname === '/sign-in', 'a forged session cookie is not trusted: the session is checked with the auth service', `${forged.status} ${forged.headers.get('location')}`);
  const html = await (await fetch(url('/home'), { headers: { cookie: 'sb-127-auth-token=base64-eyJhY2Nlc3NfdG9rZW4iOiJ4In0' } })).text();
  check(!html.includes('app-main'), 'no app content is served with a forged cookie');
});

await section('c1 expired and refreshed sessions', async () => {
  const revoked = await signInAs(browser, server, `revoked-${rand()}@example.test`);
  const page = await newPage(browser, VIEWPORTS.desktop, { storageState: revoked.state });
  await open(page, url('/home'));
  check(new URL(page.url()).pathname === '/home', 'a valid session opens Home');
  server.stub.revoke(revoked.email);
  await open(page, url('/pods'));
  const u = new URL(page.url());
  check(u.pathname === '/sign-in' && u.searchParams.get('reason') === 'expired' && u.searchParams.get('next') === '/pods', 'a session ended by the auth service redirects to sign-in, marked expired, keeping the page', page.url());
  check((await page.textContent('[role="status"]'))?.includes('Your session ended'), 'the session-ended notice is shown');
  await page.close();

  const short = await signInAs(browser, server, `short-${rand()}@example.test`, testPassword(), { accessTtl: 2 });
  const before = server.stub.requests().filter((r) => r.includes('grant_type=refresh_token')).length;
  const p2 = await newPage(browser, VIEWPORTS.desktop, { storageState: short.state });
  await new Promise((r) => setTimeout(r, 2500));
  await open(p2, url('/inbox'));
  const after = server.stub.requests().filter((r) => r.includes('grant_type=refresh_token')).length;
  check(new URL(p2.url()).pathname === '/inbox' && after > before, 'an expired access token is refreshed by the proxy and the visit continues', `${before} -> ${after} refreshes, at ${p2.url()}`);
  const fresh = (await authCookies(p2))[0]?.value;
  check(!!fresh && fresh !== short.state.cookies.find((c) => /auth-token/.test(c.name))?.value, 'the refreshed session is written back to the cookie');
  await p2.close();
});

await section('c1 refresh rate limit (HTTP 429) keeps the session (GAP-25 option D)', async () => {
  const refreshes = () => server.stub.requests().filter((q) => q.includes('grant_type=refresh_token')).length;
  const cookieOf = (state) => state.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
  const authOf = (cookies) => cookies.filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name)).map((c) => `${c.name}=${c.value}`).sort().join('; ');
  const deletesAuth = (r) => r.headers.getSetCookie().some((c) => /^sb-.+-auth-token/.test(c) && /max-age=0|expires=thu, 01 jan 1970/i.test(c));

  // An account whose access token lasts 2 s, so the next request must refresh it.
  const s = await signInAs(browser, server, `busy-${rand()}@example.test`, testPassword(), { accessTtl: 2 });
  const original = authOf(s.state.cookies);
  const cookie = cookieOf(s.state);
  await new Promise((r) => setTimeout(r, 2500));
  server.stub.rateLimitRefresh(s.email, true);
  try {
    const before = refreshes();
    const home = await fetch(url('/home'), { redirect: 'manual', headers: { cookie } });
    const homeBody = await home.text();
    check(refreshes() > before, 'the expired access token made the proxy try a refresh, which got 429', `${before} -> ${refreshes()}`);
    check(home.status === 503 && !home.headers.get('location') && home.headers.get('retry-after') === '30', 'protected page under a refresh 429: 503 "try again", not a sign-in redirect', `${home.status} ${home.headers.get('location')}`);
    check(!homeBody.includes('app-main') && !homeBody.includes(s.email), 'no app content: the request is not treated as signed in');
    check(!deletesAuth(home), 'the session cookies are not deleted', home.headers.getSetCookie().join(' | '));

    const pub = await fetch(url('/sign-in'), { redirect: 'manual', headers: { cookie } });
    const pubBody = await pub.text();
    check(pub.status === 200 && pubBody.includes('Welcome back') && !deletesAuth(pub), 'a public page is served as to a visitor who is not signed in (no redirect to Home), cookies kept', String(pub.status));

    const post = await postForm('/forgot-password', await pageForm('/forgot-password'), { email: s.email }, { cookie });
    check(post.status === 503 && !deletesAuth(post), 'a form post (server action) under a refresh 429 gets 503 and keeps the cookies', String(post.status));

    const page = await newPage(browser, VIEWPORTS.desktop, { storageState: s.state });
    const resp = await page.goto(url('/home'));
    check(resp?.status() === 503 && new URL(page.url()).pathname === '/home' && authOf(await page.context().cookies()) === original, 'in the browser: the same page answers 503 and the session cookies are unchanged', `${resp?.status()} ${page.url()}`);
    await page.close();
  } finally {
    server.stub.rateLimitRefresh(s.email, false);
  }
  // The limit passes: the same, untouched session refreshes and works again.
  const again = await newPage(browser, VIEWPORTS.desktop, { storageState: s.state });
  await open(again, url('/home'));
  check(new URL(again.url()).pathname === '/home' && authOf(await again.context().cookies()) !== original && (await again.$('#app-main')) !== null, 'once the limit passes, the kept session refreshes and Home opens signed in', again.url());
  await again.close();

  // A genuinely invalid refresh token (the session was revoked) still signs the person out.
  const gone = await signInAs(browser, server, `gone-${rand()}@example.test`, testPassword(), { accessTtl: 2 });
  await new Promise((r) => setTimeout(r, 2500));
  server.stub.revoke(gone.email);
  const ended = await newPage(browser, VIEWPORTS.desktop, { storageState: gone.state });
  await open(ended, url('/pods'));
  const eu = new URL(ended.url());
  check(eu.pathname === '/sign-in' && eu.searchParams.get('reason') === 'expired' && authOf(await ended.context().cookies()) === '', 'a revoked refresh token (400, not 429) still ends the session: cookies cleared, "session ended" sign-in', ended.url());
  await ended.close();
});

await section('c1 password reset', async () => {
  const email = `reset-${rand()}@example.test`;
  const oldPassword = testPassword();
  const newPassword = testPassword();
  // The account is also signed in on another device, which a password reset must sign out.
  const otherDevice = await signInAs(browser, server, email, oldPassword);
  const page = await visitorPage();
  await open(page, url('/sign-in'));
  await page.click('a:has-text("Forgot your password?")');
  await page.waitForURL('**/forgot-password');
  await page.click('button[type="submit"]');
  check((await page.evaluate(() => document.activeElement?.id)) === 'reset-email', 'an empty reset request is caught and focused');
  const unknown = `nobody-${rand()}@example.test`;
  await page.fill('#reset-email', unknown);
  await page.click('button[type="submit"]');
  const neutral = (await page.textContent('[role="status"]'))?.trim();
  check(neutral?.startsWith('Check your email') && server.stub.mailTo(unknown) === null, 'an unknown address gets the normal answer and no email', neutral);
  await open(page, url('/forgot-password'));
  await page.fill('#reset-email', email);
  await page.click('button[type="submit"]');
  check((await page.textContent('[role="status"]'))?.trim() === neutral, 'a real address gets exactly the same answer');
  const link = server.stub.mailTo(email);
  const back = link && new URL(new URL(link).searchParams.get('redirect_to') || '/', 'http://x');
  check(!!back && back.origin === server.url && back.pathname === '/auth/callback' && back.searchParams.get('next') === '/reset-password', 'the reset email links back to this site’s callback', back ? back.toString() : 'no link');
  await open(page, link);
  check(new URL(page.url()).pathname === '/reset-password' && (await page.textContent('h1'))?.trim() === 'Choose a new password', 'the link signs you in for the reset and opens the new-password form', page.url());
  const cookieOf = async (p) => (await p.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ');
  const resetForm = await pageForm('/reset-password', { headers: { cookie: await cookieOf(page) } });
  await page.fill('#new-password', newPassword);
  await page.fill('#confirm-password', newPassword + 'x');
  await page.click('button:has-text("Save new password")');
  check((await page.textContent('form'))?.includes('The two passwords do not match.'), 'the two passwords must match');
  await page.fill('#new-password', oldPassword);
  await page.fill('#confirm-password', oldPassword);
  await page.click('button:has-text("Save new password")');
  check((await page.textContent('main [role="alert"]'))?.includes('not used for this account before'), 'the current password cannot be reused');
  await page.fill('#new-password', newPassword);
  await page.fill('#confirm-password', newPassword);
  await page.click('button:has-text("Save new password")');
  check((await page.textContent('[role="status"] h2'))?.trim() === 'Password changed', 'the new password is saved');
  check(server.stub.sessionCount(email) === 1, 'changing the password signs out every other session of the account', String(server.stub.sessionCount(email)));
  const elsewhere = await newPage(browser, VIEWPORTS.desktop, { storageState: otherDevice.state });
  await open(elsewhere, url('/home'));
  check(new URL(elsewhere.url()).pathname === '/sign-in', 'the other device is asked to sign in again', elsewhere.url());
  await elsewhere.close();
  // An ordinary signed-in session (not opened from a reset link) cannot change a password, even by
  // sending the form directly.
  const ordinary = await newPage(browser, VIEWPORTS.desktop);
  await open(ordinary, url('/reset-password'));
  check((await ordinary.textContent('h1'))?.trim() === 'This link has expired' && !(await ordinary.$('#new-password')), 'signed in without a reset link: no new-password form');
  await ordinary.close();
  const forced = await postForm('/reset-password', resetForm, { password: 'a whole new password', confirm: 'a whole new password' }, { cookie: sessionCookie() });
  const fl = new URL(forced.headers.get('location') || '/', server.url);
  check(forced.status === 303 && fl.pathname === '/sign-in' && fl.searchParams.get('reason') === 'link-expired', 'sending the form with an ordinary session is refused', `${forced.status} ${forced.headers.get('location')}`);
  await open(page, url('/home'));
  await page.click('button:has-text("Account")');
  await Promise.all([page.waitForURL('**/sign-in?reason=signed-out'), page.click('button:has-text("Sign out")')]);
  await signInWith(page, email, oldPassword);
  check(!!(await page.textContent('main [role="alert"]')), 'the old password no longer works');
  await signInWith(page, email, newPassword);
  await page.waitForURL('**/home');
  check(true, 'the new password signs in');
  await page.context().clearCookies();
  await open(page, link);
  const used = new URL(page.url());
  check(used.pathname === '/sign-in' && used.searchParams.get('reason') === 'link-expired' && (await page.textContent('[role="status"]'))?.includes('That link has expired'), 'a used link is refused with a clear notice', page.url());
  await open(page, url('/auth/callback?code=forged&next=https%3A%2F%2Fevil.example'));
  check(new URL(page.url()).pathname === '/sign-in' && new URL(page.url()).searchParams.get('reason') === 'link-expired', 'a forged code is refused and an outside next is never followed');
  await open(page, url('/reset-password'));
  check((await page.textContent('h1'))?.trim() === 'This link has expired' && !(await page.$('#new-password')), 'the reset page without a valid link offers a new link, not a form');
  await page.close();
});

await section('c1 email links never use the request’s host', async () => {
  // A direct request can set Origin, Host and X-Forwarded-Host to anything (Next.js only checks that
  // they agree). The reset link must still point at SITE_URL, never at the attacker's host.
  const email = `host-${rand()}@example.test`;
  server.stub.createUser(email, testPassword());
  const r = await postForm('/forgot-password', await pageForm('/forgot-password'), { email }, { origin: 'http://evil.example', 'x-forwarded-host': 'evil.example' });
  const html = await r.text();
  check(r.status === 200 && html.includes('Check your email'), 'the forged-host request is answered normally (so the check below is meaningful)', String(r.status));
  const link = server.stub.mailTo(email);
  const back = link && new URL(new URL(link).searchParams.get('redirect_to') || '/', 'http://x');
  check(!!back && back.origin === server.url && !link.includes('evil.example'), 'the reset link points at this site (SITE_URL), not the forged host', back ? back.toString() : 'no link');
  for (const [label, headers] of FORGED_HOSTS) {
    const bounce = await rawGet(server.url, '/home', headers);
    const where = new URL(bounce.location || '/', server.url);
    check(bounce.status === 307 && where.origin === server.url && where.pathname === '/sign-in' && !bounce.location.includes('evil'), `the sign-in redirect stays on this site with a forged ${label}`, `${bounce.status} ${bounce.location}`);
    const cb = await rawGet(server.url, '/auth/callback?code=forged&next=%2Fhome', headers);
    const cbTo = new URL(cb.location || '/', server.url);
    check(cb.status === 307 && cbTo.origin === server.url && cbTo.pathname === '/sign-in' && !cb.location.includes('evil'), `a failed email link goes to sign-in on this site with a forged ${label}`, `${cb.status} ${cb.location}`);
  }
});

await section('c1 answers do not reveal accounts (findings from the real-Supabase checks V7, V16)', async () => {
  // V7: the service's per-account email interval (429 over_email_send_rate_limit) only ever applies to an
  // address that has an account, so sign-up and reset must answer it exactly like a new or unknown address.
  const known = `known-${rand()}@example.test`;
  server.stub.createUser(known, testPassword());
  server.stub.emailIntervalFor(known, true);
  const unknown = `unknown-${rand()}@example.test`;
  try {
    const forgot = await pageForm('/forgot-password');
    const resetKnown = await (await postForm('/forgot-password', forgot, { email: known })).text();
    const resetUnknown = await (await postForm('/forgot-password', forgot, { email: unknown })).text();
    check(resetKnown.includes('Check your email') && !resetKnown.includes('Too many attempts') && resetUnknown.includes('Check your email'), 'password reset inside the service’s email interval gets the same answer as an unknown address');
    const signUp = await pageForm('/sign-up');
    const upKnown = await (await postForm('/sign-up', signUp, { email: known, password: testPassword() })).text();
    check(upKnown.includes('Check your email') && !upKnown.includes('Too many attempts'), 'sign-up inside the service’s email interval gets the neutral “check your email” answer');
  } finally {
    server.stub.emailIntervalFor(known, false);
  }

  // V16: a failed sign-in takes at least 600 ms, whether or not the address has an account.
  const signIn = await pageForm('/sign-in');
  const timed = async (email) => {
    const t = Date.now();
    await (await postForm('/sign-in', signIn, { email, password: 'wrong-password-123' })).text();
    return Date.now() - t;
  };
  const tKnown = await timed(known);
  const tUnknown = await timed(`nobody-${rand()}@example.test`);
  check(tKnown >= 600 && tUnknown >= 600, 'a failed sign-in takes at least 600 ms for a real account and for an unknown address', `${tKnown} ms / ${tUnknown} ms`);
});

await section('c1 pilot sign-in and email limits (GAP-25, approved thresholds)', async () => {
  const signIn = await pageForm('/sign-in');
  const tokenCalls = () => server.stub.requests().filter((q) => q.includes('grant_type=password')).length;
  const at = (ip) => ({ 'x-real-ip': ip });
  const account = () => { const email = `acct-${rand()}@example.test`; const password = testPassword(); server.stub.createUser(email, password); return { email, password }; };
  const fail = (email, headers) => postForm('/sign-in', signIn, { email, password: 'wrong-password-123' }, headers);
  const paused = async (r) => r.status === 200 && (await r.text()).includes('Too many attempts');

  // Per account and address, 10 per 15 min. Without a trusted address every visitor shares one key, so it
  // is a per-account limit: the 11th attempt is refused, even with the right password, and the auth
  // service is not asked.
  const a = account();
  for (let i = 0; i < 10; i++) await fail(a.email);
  const before = tokenCalls();
  check(await paused(await postForm('/sign-in', signIn, a)) && tokenCalls() === before, 'after 10 failed sign-ins the account is paused, and the auth service is not asked');
  const other = account();
  check((await postForm('/sign-in', signIn, other)).status === 303, 'other accounts still sign in');

  // With a trusted address, 10 failures from one address pause only that address for that account.
  const b = account();
  for (let i = 0; i < 10; i++) await fail(b.email, at('203.0.113.21'));
  check(await paused(await postForm('/sign-in', signIn, b, at('203.0.113.21'))), 'after 10 failures from one address, that address is paused for the account');
  check((await postForm('/sign-in', signIn, b, at('203.0.113.22'))).status === 303, 'the owner signs in from another address: one address cannot lock the account');

  // Per account across all addresses, 50 per hour: 10 failures from each of 5 addresses, then every
  // address is paused for that account.
  const c = account();
  for (let n = 31; n <= 35; n++) for (let i = 0; i < 10; i++) await fail(c.email, at(`203.0.113.${n}`));
  check(await paused(await postForm('/sign-in', signIn, c, at('203.0.113.40'))), 'after 50 failures from any addresses within the hour, the account is paused everywhere');

  // Per visitor address, 50 per 15 min across any accounts.
  for (let i = 0; i < 50; i++) await fail(`guess-${i}-${rand()}@example.test`, at('203.0.113.9'));
  const d = account();
  check(await paused(await postForm('/sign-in', signIn, d, at('203.0.113.9'))), 'after 50 failed sign-ins from one address, that address is paused');
  check((await postForm('/sign-in', signIn, d, at('203.0.113.10'))).status === 303, 'another address is not affected');

  // Account emails: 3 per address per hour, then "too many attempts" (no email is sent).
  const forgot = await pageForm('/forgot-password');
  const inbox = `mail-${rand()}@example.test`;
  const answers = [];
  for (let i = 0; i < 4; i++) answers.push(await (await postForm('/forgot-password', forgot, { email: inbox })).text());
  check(answers.slice(0, 3).every((t) => t.includes('Check your email')) && answers[3].includes('Too many attempts'), 'the fourth reset request for one address within the hour is refused');

  // Emails from one visitor address: 60 per hour, enough for an onboarding session on one network.
  const venue = at('203.0.113.50');
  const sent = [];
  for (let i = 0; i < 61; i++) sent.push(await (await postForm('/forgot-password', forgot, { email: `venue-${i}-${rand()}@example.test` }, venue)).text());
  check(sent.slice(0, 60).every((t) => t.includes('Check your email')), '60 reset or sign-up emails from one address within the hour are allowed');
  check(sent[60].includes('Too many attempts'), 'the 61st from that address is refused');
});

await section('c1 simultaneous sign-in attempts cannot get past the limits (GAP-25 option E)', async () => {
  const signIn = await pageForm('/sign-in');
  const tokenCalls = () => server.stub.requests().filter((q) => q.includes('grant_type=password')).length;
  const at = (ip) => ({ 'x-real-ip': ip });
  const account = () => { const email = `race-${rand()}@example.test`; const password = testPassword(); server.stub.createUser(email, password); return { email, password }; };
  const attempt = (values, headers) => postForm('/sign-in', signIn, values, headers);
  const paused = async (r) => r.status === 200 && (await r.text()).includes('Too many attempts');
  const burst = async (n, make) => {
    const before = tokenCalls();
    const answers = await Promise.all(Array.from({ length: n }, (_, i) => make(i)));
    const refused = (await Promise.all(answers.map(paused))).filter(Boolean).length;
    return { reached: tokenCalls() - before, refused };
  };

  // 20 wrong passwords for one account at the same moment, no trusted address: at most 10 reach the auth
  // service, the rest are refused, and afterwards even the right password is paused.
  const a = account();
  const b1 = await burst(20, () => attempt({ email: a.email, password: 'wrong-password-123' }));
  check(b1.reached <= 10 && b1.refused >= 10, '20 simultaneous failed sign-ins: at most 10 reach the auth service, the rest are refused', `reached ${b1.reached}, refused ${b1.refused}`);
  check(await paused(await attempt(a)), 'after the burst the account is paused, even for the right password');

  // The same burst from one address: limited per account and address; the owner elsewhere is unaffected.
  const b = account();
  const b2 = await burst(20, () => attempt({ email: b.email, password: 'wrong-password-123' }, at('203.0.113.61')));
  check(b2.reached <= 10 && b2.refused >= 10, '20 simultaneous failures from one address: at most 10 reach the auth service', `reached ${b2.reached}, refused ${b2.refused}`);
  check((await attempt(b, at('203.0.113.62'))).status === 303, 'the owner still signs in from another address');

  // 60 simultaneous failures from one address across different accounts: at most 50 reach the service.
  const b3 = await burst(60, (i) => attempt({ email: `spray-${i}-${rand()}@example.test`, password: 'wrong-password-123' }, at('203.0.113.63')));
  check(b3.reached <= 50 && b3.refused >= 10, '60 simultaneous failures from one address: at most 50 reach the auth service', `reached ${b3.reached}, refused ${b3.refused}`);

  // Right and wrong passwords together: still at most 10 reach the service, and the account is not locked
  // for its owner on another address.
  const c = account();
  const b4 = await burst(20, (i) => attempt(i === 0 ? c : { email: c.email, password: 'wrong-password-123' }, at('203.0.113.64')));
  check(b4.reached <= 10, 'a burst mixing the right and wrong passwords: at most 10 reach the auth service', `reached ${b4.reached}`);
  check((await attempt(c, at('203.0.113.65'))).status === 303, 'after the mixed burst the owner signs in from another address');

  // Successful sign-ins are given back: 55 in a row for one account from one address all succeed. (Counted
  // as attempts, they would hit the 10 per address and 50 per account limits.)
  const d = account();
  let ok = 0;
  for (let i = 0; i < 55; i++) if ((await attempt(d, at('203.0.113.66'))).status === 303) ok++;
  check(ok === 55, '55 successful sign-ins in a row are never limited: a success is not counted', `${ok} of 55`);

  // A success clears that address's failures: 9 failures, a success, then 10 more failures reach the service
  // before the 11th is paused.
  const e = account();
  for (let i = 0; i < 9; i++) await attempt({ email: e.email, password: 'wrong-password-123' }, at('203.0.113.67'));
  check((await attempt(e, at('203.0.113.67'))).status === 303, 'the right password works after 9 failures');
  const before = tokenCalls();
  for (let i = 0; i < 10; i++) await attempt({ email: e.email, password: 'wrong-password-123' }, at('203.0.113.67'));
  check(tokenCalls() - before === 10 && (await paused(await attempt({ email: e.email, password: 'wrong-password-123' }, at('203.0.113.67')))), 'a success clears that address’s count: 10 more failures are allowed, then the 11th is paused');

  // Deterministic: a success must not wipe out a wrong-password attempt that is still in flight.
  // 8 completed failures; a 9th (W) is held at the auth service; the right password (S) completes meanwhile
  // and clears the completed failures; then W is answered "wrong password" and must still count. So exactly
  // 9 more failures fit before the limit of 10 (had W been erased, a 10th would get through).
  const f = account();
  const addr = at('203.0.113.68');
  const wrong = { email: f.email, password: 'wrong-password-123' };
  for (let i = 0; i < 8; i++) await attempt(wrong, addr);
  const hold = server.stub.holdNextWrongPassword(f.email);
  const pendingW = attempt(wrong, addr);
  await hold.arrived;
  const s = await attempt(f, addr);
  check(s.status === 303, 'while a wrong-password attempt is held in flight, the right password signs in', String(s.status));
  hold.release();
  const w = await pendingW;
  check(w.status === 200 && (await w.text()).includes('do not match an account'), 'the held attempt then completes as a wrong password', String(w.status));
  const start = tokenCalls();
  for (let i = 0; i < 9; i++) await attempt(wrong, addr);
  const reachedAfter = tokenCalls() - start;
  const tenth = await attempt(wrong, addr);
  check(reachedAfter === 9 && (await paused(tenth)) && tokenCalls() - start === 9, 'the in-flight failure survived the success’s reset: 9 more failures fit, then the next is paused', `reached ${reachedAfter} of 9; 10th ${tenth.status}`);
});

await section('c1 not configured fails closed', async () => {
  const bare = await startServer(3104, { auth: false });
  try {
    const page = await newPage(browser, VIEWPORTS.desktop, { signedIn: false });
    await open(page, bare.url + '/sign-in');
    check((await page.textContent('[data-backend-notice]'))?.includes('Accounts are not open yet'), 'without auth settings, sign-in says accounts are not open');
    await signInWith(page, 'someone@example.test', 'any-password-123');
    check((await page.textContent('main [role="alert"]'))?.includes('Nothing you entered was sent'), 'submitting sends nothing and says so');
    const r = await fetch(bare.url + '/home', { redirect: 'manual' });
    check(r.status === 503 && !r.headers.get('location') && !(await r.text()).includes('app-main'), 'protected pages are refused (503) with no redirect and no app content (fail closed)', `${r.status} ${r.headers.get('location')}`);
    const cb = await fetch(bare.url + '/auth/callback?code=x&next=%2Fhome', { redirect: 'manual' });
    check(cb.status === 503 && !cb.headers.get('location'), 'the email-link callback is refused (503) and redirects nowhere', `${cb.status} ${cb.headers.get('location')}`);
    await page.close();
  } finally { bare.stop(); }
});

// The auth service is configured but SITE_URL is missing or unsafe: authentication must be off, and no
// response may redirect anywhere, whatever Host or X-Forwarded-Host the request claims.
for (const [label, siteUrl, port] of [['missing', '', 3105], ['invalid (plain http to another host)', 'http://evil.example', 3106], ['invalid (has a path)', 'https://app.example.org/x', 3107]]) {
  await section(`c1 SITE_URL ${label} fails closed`, async () => {
    const odd = await startServer(port, { siteUrl });
    try {
      const page = await newPage(browser, VIEWPORTS.desktop, { signedIn: false });
      await open(page, odd.url + '/sign-in');
      check((await page.textContent('[data-backend-notice]'))?.includes('Accounts are not open yet'), `SITE_URL ${label}: sign-in says accounts are not open`);
      await signInWith(page, 'someone@example.test', 'any-password-123');
      check((await page.textContent('main [role="alert"]'))?.includes('Nothing you entered was sent') && odd.stub.requests().filter((q) => q.startsWith('POST /auth')).length === 0, `SITE_URL ${label}: nothing is sent to the auth service`);
      await page.close();
      for (const [h, headers] of [['no forged header', {}], ...FORGED_HOSTS]) {
        for (const path of ['/home', '/auth/callback?code=x&next=%2Fhome']) {
          const r = await rawGet(odd.url, path, headers);
          check(r.status === 503 && r.location === '', `SITE_URL ${label}, ${h}: ${path.split('?')[0]} answers 503 with no redirect`, `${r.status} ${r.location}`);
        }
      }
    } finally { odd.stop(); }
  });
}

await section('ui-1a auth', async () => {
  const page = await visitorPage();
  await open(page, url('/sign-in'));
  const sw = await page.$$eval('nav[aria-label="Account"] a', (as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href'), a.getAttribute('aria-current')]));
  check(JSON.stringify(sw) === JSON.stringify([['Sign in', '/sign-in', 'page'], ['Create account', '/sign-up', null]]), 'one auth experience: Sign in / Create account switch, current mode marked', JSON.stringify(sw));
  await page.click('button[type="submit"]');
  const focused = await page.evaluate(() => document.activeElement?.id);
  const invalid = await page.$$eval('[aria-invalid="true"]', (els) => els.map((e) => e.id));
  check(focused === 'auth-email' && invalid.includes('auth-email') && invalid.includes('auth-password'), 'empty sign-in: both fields flagged, focus moves to the email field', `${focused} | ${invalid}`);
  await page.fill('#auth-email', 'not-an-email');
  await page.fill('#auth-password', 'x');
  await page.click('button[type="submit"]');
  check((await page.$eval('#auth-email', (e) => e.getAttribute('aria-invalid'))) === 'true', 'an invalid email address is rejected');
  await open(page, url('/sign-up'));
  await page.fill('#auth-email', 'ada@example.com');
  await page.fill('#auth-password', 'short');
  await page.click('button[type="submit"]');
  check((await page.evaluate(() => document.activeElement?.id)) === 'auth-password', 'sign-up: a password under 12 characters is rejected and focused');
  await page.click('button:has-text("Show password")');
  check((await page.$eval('#auth-password', (e) => e.type)) === 'text', 'Show password reveals the password');
  check(!(await page.$('main [role="alert"]')), 'browser-side checks run before anything is sent: no server message for invalid input');
  await page.close();
});

await section('ui-1a onboarding', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  const h1 = async () => (await page.textContent('h1'))?.trim();
  const cont = () => page.click('button:has-text("Continue")');
  await open(page, url('/onboarding'));
  check((await h1()) === 'Welcome to Ceempod', 'onboarding starts with a welcome step');
  check((await page.$$eval('ol[aria-label="Setup steps"] li', (l) => l.length)) === 5, 'the five setup steps are listed');
  check(!!(await page.$('[data-backend-notice]')), 'every step says answers stay in this tab and are not sent');
  await page.click('button:has-text("Get started")');
  check((await h1()) === 'About you' && (await page.evaluate(() => document.activeElement?.tagName)) === 'H1', 'moving on changes the heading and moves focus to it');
  await cont();
  check(await focusMovesTo(page, 'onboarding-errors'), 'missing answers: the error summary appears and receives focus');
  const stages = await page.$$eval('fieldset:first-of-type input[name="stage"] + label', (ls) => ls.map((l) => l.textContent.trim()));
  check(stages.length === 6 && stages.some((s) => /school, college or university/.test(s)) && stages.some((s) => /Working/.test(s)), 'stage options are not limited to university students', stages.join(' | '));
  await page.fill('input[autocomplete="given-name"]', 'Ada');
  await page.getByRole('radio', { name: 'Changing careers' }).check();
  await page.getByRole('radio', { name: /^Both/ }).check();
  await cont();
  check((await h1()) === 'What you want to work on', 'valid answers move to the next step');
  for (const n of ['Software development', 'Design and user experience', 'Data and AI', 'Product management', 'Marketing and growth']) await page.getByRole('checkbox', { name: n }).check();
  check(await page.getByRole('checkbox', { name: 'Writing and content' }).isDisabled(), 'at most five areas: further choices are disabled');
  await page.getByRole('checkbox', { name: 'Marketing and growth' }).uncheck();
  await cont();
  await page.getByRole('radio', { name: 'Build a project with other people' }).check();
  await page.getByRole('radio', { name: '3 to 6 hours a week' }).check();
  await cont();
  check((await h1()) === 'Privacy and review', 'the last step is privacy and review');
  const rows = await page.$$eval('dl > div', (ds) => ds.map((d) => [d.querySelector('dt').textContent.trim(), d.querySelector('dd').textContent.trim()]));
  const row = (k) => rows.find((r) => r[0] === k)?.[1];
  check(row('Name') === 'Ada' && row('How you take part') === 'Both' && row('Areas') === 'Software development, Design and user experience, Data and AI, Product management', 'review shows the answers in plain words', JSON.stringify(rows));
  await page.getByRole('button', { name: 'Change name' }).click();
  check((await h1()) === 'About you' && (await page.inputValue('input[autocomplete="given-name"]')) === 'Ada', 'Change returns to the right step with the answer kept');
  await cont(); await cont(); await cont();
  await page.click('button:has-text("Finish setup")');
  check((await h1()) === 'You are set up, Ada', 'finishing shows the completion screen');
  await page.reload({ waitUntil: 'networkidle' });
  check((await page.textContent('main')).includes('We kept your earlier answers in this tab.'), 'answers survive a reload in the same tab');
  await page.click('button:has-text("Start over")');
  const stored = await page.evaluate(() => sessionStorage.getItem('ceempod:onboarding-draft:v1'));
  check(stored === null && !(await page.textContent('main')).includes('We kept your earlier answers'), 'Start over clears the stored answers');
  check(writes.length === 0, 'nothing is sent: no non-GET requests during onboarding', writes.slice(0, 3).join(', '));
  await page.close();
});

await section('ui-1a dashboard', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  await open(page, url('/home'));
  check((await page.textContent('h1'))?.trim() === 'Welcome to Ceempod' && (await page.textContent('[data-backend-notice]'))?.includes('You are signed in. Pods, projects and activity are not connected yet'), 'signed-in /home with no data source: welcome and an honest "not connected yet" notice');
  const journey = await page.$$eval('main ol li a', (as) => as.map((a) => a.getAttribute('href')));
  check(JSON.stringify(journey) === JSON.stringify(['/onboarding', '/discover', '/pods']), 'getting-started journey in order, without "create account" once signed in', journey.join(', '));
  const text = await page.textContent('main');
  check(!/\d+\s*%|\b\d+\s+(members?|tasks?|projects?|pods?|hours?)\b/i.test(text), 'no invented statistics on the dashboard');
  await open(page, url('/design/dashboard'));
  const panels = await page.$$eval('main section[aria-labelledby] > div > h2, main section[aria-labelledby] > h2', (hs) => hs.map((h) => h.textContent.trim()));
  check(['Your next steps', 'Your Pods', 'Projects', 'Assigned to you', 'Coming up', 'Recent activity', 'Progress'].every((t) => panels.includes(t)), 'signed-in dashboard: next steps and all six sections', panels.join(', '));
  const empties = await page.$$eval('main h3', (hs) => hs.map((h) => h.textContent.trim()));
  const expected = ['You are not in a Pod yet', 'No projects yet', 'Nothing assigned to you', 'Nothing scheduled', 'No activity yet', 'No progress recorded yet'];
  check(expected.every((t) => empties.includes(t)), 'every empty section explains itself', empties.join(', '));
  check(empties.includes('Finish setting up your profile') && empties.includes('Find a Pod'), 'new-member guidance comes from the member’s own (empty) data');
  await page.close();
});

await section('ui-1a responsive', async () => {
  for (const w of [320, 390, 768, 1024, 1440]) {
    for (const p of ['/home', '/sign-in', '/sign-up', '/forgot-password', '/onboarding', '/design/dashboard']) {
      const page = await pageFor(browser, { width: w, height: 900 }, p);
      await open(page, url(p));
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      check(sw <= w, `no horizontal overflow on ${p} at ${w}px`, `scrollWidth ${sw}`);
      await page.close();
    }
  }
});

// ---------- 7c. UI-1B: Discover, My Pods, Start a Pod, Pod workspace. Pods are not connected yet.
await section('ui-1b discover', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  await open(page, url('/discover'));
  check((await page.textContent('h1'))?.trim() === 'Discover', '/discover has its own page heading');
  const cur = await page.$eval('nav[aria-label="Main"] a[aria-current="page"]', (a) => a.textContent.trim());
  check(cur === 'Discover', 'Discover is the current destination', cur);
  const empty = await page.textContent('main');
  check(empty.includes('No open Pods can be shown yet') && !!(await page.$('[data-backend-notice]')), 'no listings: an honest "cannot be shown yet" state, no examples');
  await page.fill('input[type="search"]', 'maps');
  check(!!(await page.$('button:has-text("Clear 1 filter")')), 'typing a search counts as one active filter');
  await page.getByLabel('Area').selectOption('design');
  await page.getByRole('checkbox', { name: 'Only Pods with open places' }).check();
  check(!!(await page.$('button:has-text("Clear 3 filters")')), 'area and open-places filters are counted too');
  await page.click('button:has-text("Clear 3 filters")');
  const reset = await page.evaluate(() => ({ q: document.querySelector('input[type="search"]').value, area: document.querySelector('select').value, open: document.querySelector('input[type="checkbox"]').checked }));
  check(reset.q === '' && reset.area === '' && reset.open === false, 'Clear filters resets every filter', JSON.stringify(reset));
  check((await page.$eval('main a[href="/pods/new"]', (a) => a.textContent.trim())) === 'Start a Pod', 'Discover offers to start a Pod');
  check((await page.$$eval('main ol li', (l) => l.length)) === 3, 'How Pods form: three steps');
  await page.close();
});

await section('ui-1b my pods and workspace route', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  await open(page, url('/pods'));
  check((await page.textContent('h1'))?.trim() === 'My Pods' && !!(await page.$('[data-backend-notice]')), '/pods: heading and honest notice');
  const links = await page.$$eval('main header a', (as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')]));
  check(JSON.stringify(links) === JSON.stringify([['Find a Pod', '/discover'], ['Start a Pod', '/pods/new']]), 'My Pods offers Find a Pod and Start a Pod', JSON.stringify(links));
  const ws = await authedFetch('/pods/design-pod-1');
  const html = await ws.text();
  check(ws.status === 200 && html.includes('Pods are not connected yet, so this Pod cannot be shown') && html.includes('data-backend-notice') && !html.includes('could not be loaded'), 'a Pod workspace URL, signed in: an honest "not connected yet" state, not an error');
  for (const bad of ['/pods/BAD_ID', '/pods/a%20b', '/pods/-lead']) {
    const r = await authedFetch(bad);
    check(r.status === 404, `malformed Pod id is 404 (${bad})`, String(r.status));
  }
  await open(page, url('/pods/new'));
  const cur = await page.$eval('nav[aria-label="Main"] a[aria-current="page"]', (a) => a.textContent.trim());
  check(cur === 'My Pods', 'Start a Pod sits under My Pods in the navigation', cur);
  await page.close();
});

await section('ui-1b start a pod (phone width)', async () => {
  const page = await newPage(browser, VIEWPORTS.mobile);
  const writes = trackWrites(page);
  const h1 = async () => (await page.textContent('h1'))?.trim();
  const cont = () => page.click('button:has-text("Continue")');
  await open(page, url('/pods/new'));
  check((await h1()) === 'What your Pod is for' && !!(await page.$('[data-backend-notice]')), 'Start a Pod: first step and the "cannot be saved yet" notice');
  await cont();
  check(await focusMovesTo(page, 'pod-errors'), 'missing answers: the error summary appears and receives focus');
  await page.getByLabel('Pod name').fill('Accessible maps');
  await page.getByLabel('What will the Pod work on?').fill('too short');
  await page.getByRole('checkbox', { name: 'Software development' }).check();
  await page.getByRole('checkbox', { name: 'Design and user experience' }).check();
  await cont();
  check((await page.textContent('#pod-errors'))?.includes('Purpose'), 'a purpose under 20 characters is rejected');
  await page.getByLabel('What will the Pod work on?').fill('Build a city map app that works well with screen readers.');
  await cont();
  check((await h1()) === 'How your Pod works', 'valid purpose moves to the shape step');
  await page.getByRole('radio', { name: '3 people' }).check();
  await page.getByRole('radio', { name: '3 to 6 hours a week' }).check();
  await page.getByRole('radio', { name: /^A weekly check-in/ }).check();
  await cont();
  check((await h1()) === 'Who your Pod needs', 'moves to the roles step');
  const coord = page.getByRole('checkbox', { name: 'Coordinator (always needed)' });
  check((await coord.isChecked()) && (await coord.isDisabled()), 'the coordinator is always needed');
  for (const n of ['Builder', 'Designer', 'Researcher']) await page.getByRole('checkbox', { name: new RegExp(`^${n}`) }).first().check();
  await page.getByRole('checkbox', { name: 'Coordinator', exact: true }).check();
  await cont();
  check((await page.textContent('#pod-errors'))?.includes('A Pod of 3 can cover up to 3'), 'more responsibilities than people is rejected');
  await page.getByRole('checkbox', { name: /^Researcher/ }).first().uncheck();
  await cont();
  check((await h1()) === 'Review your Pod', 'the last step is the review');
  const rows = await page.$$eval('dl > div', (ds) => ds.map((d) => [d.querySelector('dt').textContent.trim(), d.querySelector('dd').textContent.trim()]));
  const row = (k) => rows.find((r) => r[0] === k)?.[1];
  check(row('Size') === '3 people' && row('Responsibilities needed') === 'Coordinator, Builder, Designer' && row('You will take on') === 'Coordinator', 'review shows the answers', JSON.stringify(rows));
  await page.getByRole('button', { name: 'Change size' }).click();
  check((await h1()) === 'How your Pod works' && (await page.getByRole('radio', { name: '3 people' }).isChecked()), 'Change returns to the right step with answers kept');
  await cont(); await cont();
  await page.click('button:has-text("Create Pod")');
  check((await h1()) === 'Preview of your Pod', 'Create Pod shows the preview, not a fake success');
  const pv = await page.evaluate(() => {
    const s = document.querySelector('section[aria-label="Workspace preview"]');
    return {
      badge: s.textContent.includes('Preview: not saved'),
      name: s.querySelector('h2')?.textContent.trim(),
      members: s.querySelectorAll('section[aria-labelledby="ws-members"] li').length,
      open: [...s.querySelectorAll('section[aria-labelledby="ws-roles"] li')].filter((l) => l.textContent.includes('Open')).length,
      facts: [...s.querySelectorAll('dl div')].map((d) => d.textContent.trim()),
      project: s.textContent.includes('No project chosen yet'),
    };
  });
  check(pv.badge && pv.name === 'Accessible maps' && pv.members === 1 && pv.open === 2 && pv.facts[0] === 'Members1 of 3' && pv.project, 'preview: only what was entered (one member, two open responsibilities, no project)', JSON.stringify(pv));
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check(sw <= 390, 'preview has no horizontal overflow at 390px', `scrollWidth ${sw}`);
  const ax = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  check(ax.violations.length === 0, 'axe: Pod preview has no violations', ax.violations.map((x) => `${x.id} (${x.impact})`).join(', '));
  await page.click('button:has-text("Edit details")');
  check((await h1()) === 'What your Pod is for' && (await page.getByLabel('Pod name').inputValue()) === 'Accessible maps', 'Edit details returns to the start with everything kept');
  check(writes.length === 0, 'nothing is sent: no non-GET requests while starting a Pod', writes.slice(0, 3).join(', '));
  await page.close();
});

await section('ui-1b responsive', async () => {
  for (const w of [320, 390, 768, 1024, 1440]) {
    const page = await newPage(browser, { width: w, height: 900 });
    for (const p of ['/discover', '/pods', '/pods/new', '/pods/design-pod-1', '/pods/plan', '/pods/design-pod-1/project', '/ventures/apply', '/ventures/applications', '/guild', '/design/guild', '/profile', '/settings', '/settings/privacy', '/settings/notifications', '/inbox', '/help']) {
      await open(page, url(p));
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      check(sw <= w, `no horizontal overflow on ${p} at ${w}px`, `scrollWidth ${sw}`);
    }
    await page.close();
  }
});

// ---------- 7d. UI-1C: Plan a project (objectives, milestones, work board, evidence) and a Pod's project route.
await section('ui-1c project route', async () => {
  const r = await authedFetch('/pods/design-pod-1/project');
  const html = await r.text();
  check(r.status === 200 && html.includes('Projects are not connected yet') && html.includes('data-backend-notice') && !html.includes('could not be loaded'), "a Pod's project URL, signed in: an honest not-connected state, not an error");
  for (const bad of ['/pods/BAD_ID/project', '/pods/-x/project']) check((await authedFetch(bad)).status === 404, `malformed Pod id is 404 (${bad})`);
});

await section('ui-1c planner', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  const h1 = async () => (await page.textContent('h1'))?.trim();
  const count = (status) => page.$eval(`#col-${status} span`, (s) => Number(s.textContent));
  const axe = async (label) => {
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    check(r.violations.length === 0, `axe ${label}: no violations`, r.violations.map((x) => `${x.id} (${x.impact})`).join(', '));
  };
  await open(page, url('/pods/plan'));
  check((await h1()) === 'Plan a project' && !!(await page.$('[data-backend-notice]')), 'planner: heading and "stays in this tab" notice');
  await page.click('button:has-text("Create plan")');
  check((await page.textContent('main [role="alert"]'))?.includes('Give the project a name'), 'empty setup is rejected with a clear message');
  await page.getByLabel('Project name').fill('Accessible maps');
  await page.getByLabel('Objective 1').fill('Ship a screen-reader friendly prototype');
  await page.click('button:has-text("Add another objective")');
  check(!!(await page.$('input[aria-label], label:has-text("Objective 2")')), 'objectives can be added');
  await page.getByRole('button', { name: 'Remove objective 2' }).click();
  await page.click('button:has-text("Create plan")');
  check((await h1()) === 'Accessible maps' && (await page.textContent('ul[aria-label="Objectives"]'))?.includes('screen-reader friendly'), 'Create plan shows the plan with its objective');
  check((await page.textContent('main')).includes('Add a milestone above to start the board'), 'board explains that tasks need a milestone');

  await page.locator('form').filter({ hasText: 'Add milestone' }).getByLabel('Milestone').fill('ab');
  await page.click('button:has-text("Add milestone")');
  check((await page.textContent('#ms-error'))?.includes('Name the milestone'), 'a too-short milestone is rejected');
  await page.locator('form').filter({ hasText: 'Add milestone' }).getByLabel('Milestone').fill('Research');
  await page.getByLabel('Target date').fill('2026-12-01');
  await page.click('button:has-text("Add milestone")');
  await page.locator('form').filter({ hasText: 'Add milestone' }).getByLabel('Milestone').fill('Prototype');
  await page.click('button:has-text("Add milestone")');
  const ms = await page.$$eval('ol li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ').trim()));
  check(ms.length === 2 && ms[0].includes('Research') && ms[0].includes('Target 1 Dec 2026') && ms[0].includes('No tasks yet'), 'milestones list with target date and honest progress', ms.join(' | '));

  await page.getByLabel('New task').fill('Interview three users');
  await page.click('button:has-text("Add task")');
  await page.getByLabel('New task').fill('Sketch the main screen');
  await page.locator('form').filter({ hasText: 'Add task' }).getByLabel('Milestone').selectOption({ label: 'Prototype' });
  await page.click('button:has-text("Add task")');
  check((await count('todo')) === 2, 'new tasks start in To do');

  const move = (title, to) => page.getByLabel(`Move “${title}” to`).selectOption(to);
  await move('Interview three users', 'done');
  check((await page.textContent('#board-error'))?.includes('Add evidence before marking this task done') && (await count('done')) === 0, 'Done is refused without evidence');
  await move('Interview three users', 'review');
  check((await count('review')) === 1 && (await count('todo')) === 1, 'a task moves between columns');
  await axe('planner board @1440');

  await page.getByRole('button', { name: 'Details for “Interview three users”' }).click();
  check(!!(await page.$('dialog[open]')), 'Details opens the task sheet');
  await page.getByLabel('What it shows').fill('Interview notes');
  await page.getByLabel('Link (https)').fill('http://notes.example.com/1');
  await page.click('dialog button:has-text("Add evidence")');
  check((await page.textContent('#ev-error'))?.includes('https://'), 'a non-https evidence link is refused');
  await page.getByLabel('Link (https)').fill('https://docs.example.com/interview-notes');
  await page.click('dialog button:has-text("Add evidence")');
  const ev = await page.$eval('dialog[open] ul a', (a) => [a.textContent.trim(), a.getAttribute('href'), a.getAttribute('rel'), a.getAttribute('target')]);
  check(ev[1] === 'https://docs.example.com/interview-notes' && /noopener/.test(ev[2]) && ev[3] === '_blank', 'evidence is listed as a safe external link', JSON.stringify(ev));
  check((await page.textContent('dialog[open]')).includes('Comments open when your Pod is connected'), 'comments say they are not connected (no fake thread)');
  await axe('task sheet');
  await page.keyboard.press('Escape');
  check(!(await page.$('dialog[open]')), 'Escape closes the sheet');
  await move('Interview three users', 'done');
  check((await count('done')) === 1, 'with evidence, the task can be done');
  check((await page.$$eval('ol li', (ls) => ls.map((l) => l.textContent)))[0].includes('1 of 1 tasks done'), 'milestone progress counts real tasks');

  await page.getByLabel('Show').selectOption({ label: 'Prototype' });
  check((await count('todo')) === 1 && (await count('done')) === 0, 'the board can be filtered by milestone');
  await page.getByLabel('Show').selectOption('');
  const collab = await page.$$eval('#collab-checkins ~ div h3, section[aria-labelledby^="collab-"] h3', (hs) => hs.map((h) => h.textContent.trim()));
  check(['Check-ins are not connected yet', 'Reviews are not connected yet', 'Repository activity is not connected yet'].every((t) => collab.includes(t)), 'check-ins, reviews and repository activity are honestly not connected', collab.join(' | '));

  await page.reload({ waitUntil: 'networkidle' });
  check((await h1()) === 'Accessible maps' && (await count('done')) === 1, 'the plan survives a reload in the same tab');
  await page.setViewportSize({ width: 320, height: 800 });
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check(sw <= 320, 'populated board has no horizontal overflow at 320px', `scrollWidth ${sw}`);
  await page.setViewportSize(VIEWPORTS.desktop);

  await page.click('button:has-text("Start over")');
  check((await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Cancel', 'Start over asks first, with Cancel focused');
  await page.click('dialog[open] button:has-text("Delete this plan")');
  check((await h1()) === 'Plan a project' && (await page.evaluate(() => sessionStorage.getItem('ceempod:project-plan:v1'))) === null, 'confirming deletes the plan from the tab');
  check(writes.length === 0, 'nothing is sent: no non-GET requests while planning', writes.slice(0, 3).join(', '));
  await page.close();
});

// ---------- 7e. UI-1D: venture application, my applications, Guild review (role-gated) and its preview.
await section('ui-1d apply with a venture', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  const h1 = async () => (await page.textContent('h1'))?.trim();
  const cont = () => page.click('button:has-text("Continue")');
  await open(page, url('/discover'));
  const links = await page.$$eval('section[aria-labelledby="venture-title"] a', (as) => as.map((a) => a.getAttribute('href')));
  check(JSON.stringify(links) === JSON.stringify(['/ventures/apply', '/ventures/applications']), 'Discover links to the venture application and My applications', links.join(', '));
  await open(page, url('/ventures/apply'));
  check((await h1()) === 'Your venture' && !!(await page.$('[data-backend-notice]')), 'application starts with the venture step and a "cannot be sent yet" notice');
  await cont();
  check(await focusMovesTo(page, 'app-errors'), 'missing answers: the error summary appears and receives focus');
  await page.getByLabel('Venture name').fill('Map for all');
  await page.getByLabel('One-sentence summary').fill('Accessible city maps that work well with screen readers.');
  await page.getByRole('checkbox', { name: 'Software development' }).check();
  await cont();
  await page.getByLabel('What problem does it solve, and who has it?').fill('Blind and low-vision people struggle with map apps that assume sight.');
  await page.getByLabel('How will you approach it?').fill('Start with audio-first routes for one neighbourhood, tested weekly.');
  await cont();
  await page.getByRole('radio', { name: /^A prototype/ }).check();
  await page.getByRole('radio', { name: 'With my Pod' }).check();
  await cont();
  check((await h1()) === 'Support and links', 'moves through problem and stage to support');
  await page.getByRole('checkbox', { name: 'Honest feedback on the idea' }).check();
  await page.getByRole('textbox', { name: /^Link 1/ }).fill('http://example.com/pitch');
  await cont();
  check((await page.textContent('#app-errors'))?.includes('https://'), 'a non-https link is refused');
  await page.getByRole('textbox', { name: /^Link 1/ }).fill('https://example.com/pitch');
  await page.click('button:has-text("Add another link")');
  await page.getByRole('button', { name: 'Remove link 2' }).click();
  await cont();
  check((await h1()) === 'Review and submit', 'the last step is review and submit');
  await page.click('button:has-text("Submit application")');
  check((await page.textContent('#app-errors'))?.includes('accurate'), 'submitting needs both confirmations');
  await page.getByRole('checkbox', { name: /accurate/ }).check();
  await page.getByRole('checkbox', { name: /I understand the Guild reviews applications/ }).check();
  await page.click('button:has-text("Submit application")');
  check((await h1()) === 'Your application is ready to send' && (await page.textContent('main')).includes('Nothing was sent or saved'), 'submitting ends on an honest "ready, not sent" screen');
  const statuses = await page.$$eval('#guide-title + ol li', (ls) => ls.length);
  check(statuses === 5, 'what happens next: all five statuses are explained');
  await page.click('button:has-text("Edit application")');
  check((await h1()) === 'Your venture' && (await page.getByLabel('Venture name').inputValue()) === 'Map for all', 'Edit application returns to the start with answers kept');
  check(writes.length === 0, 'nothing is sent: no non-GET requests while applying', writes.slice(0, 3).join(', '));
  await page.close();
});

await section('ui-1d my applications and Guild gate', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  await open(page, url('/ventures/applications'));
  check((await page.textContent('h1'))?.trim() === 'My applications' && !!(await page.$('[data-backend-notice]')) && !!(await page.$('#guide-title')), 'My applications: honest notice and the status guide');
  for (const p of ['/guild', '/guild/applications/app-1']) {
    await open(page, url(p));
    const text = await page.textContent('main');
    check(text.includes('You need a Guild role to see this') && text.includes('GAP-13') && !(await page.$('main form')), `${p}: signed in without a Guild role: permission state, role-granting marked undecided, no forms`);
  }
  check((await authedFetch('/guild/applications/BAD_ID')).status === 404, 'a malformed application id is 404');
  const r = await fetch(url('/ventures'), { redirect: 'manual' });
  check(r.status === 308 && r.headers.get('location') === '/pods', 'the Phase 1 /ventures redirect still goes to /pods');
  await page.close();
});

await section('ui-1d Guild review preview', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  await open(page, url('/design/guild'));
  const text = await page.textContent('main');
  check(text.includes('SAMPLE') && text.includes('Not a real application'), 'the preview is clearly labelled as sample content');
  check(text.includes('Reviewer recruitment') && text.includes('GAP-07') && text.includes('GAP-08'), 'unresolved policies are placeholders: reviewer operations, measures (GAP-07), member removal (GAP-08)');
  check(!/remove (this )?member|pause member/i.test(await page.$$eval('button', (bs) => bs.map((b) => b.textContent).join(' '))), 'no button removes or pauses a member');
  await page.click('button:has-text("Review decision")');
  check((await page.textContent('#decision-title ~ form [role="alert"]'))?.includes('Choose a decision'), 'a decision needs an outcome');
  await page.getByRole('radio', { name: /^Decline/ }).check();
  await page.getByLabel('Feedback for the applicant').fill('Too short.');
  await page.click('button:has-text("Review decision")');
  check((await page.textContent('#decision-title ~ form [role="alert"]'))?.includes('feedback'), 'a decision needs real feedback for the applicant');
  await page.getByLabel('Feedback for the applicant').fill('The problem is clear, but we need evidence that people want it. Test with five users and reapply.');
  await page.getByLabel('Confidential note').first().fill('Strong team; revisit after user testing.');
  await page.click('button:has-text("Review decision")');
  const dlg = await page.textContent('dialog[open]');
  check((await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Cancel', 'recording a decision asks first, with Cancel focused');
  check(dlg.includes('The applicant will see the decision “Not accepted”') && dlg.includes('stays inside the Guild') && dlg.includes('cannot be edited'), 'the confirmation says what the applicant sees and what stays inside the Guild', dlg.replace(/\s+/g, ' ').slice(0, 160));
  const ax = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  check(ax.violations.length === 0, 'axe: decision confirmation has no violations', ax.violations.map((x) => `${x.id} (${x.impact})`).join(', '));
  await page.click('dialog[open] button:has-text("Record")');
  check((await page.textContent('#decision-title ~ [role="status"]'))?.includes('cannot be recorded yet'), 'confirming says plainly that decisions cannot be recorded yet');
  await page.getByLabel('Add a confidential note').fill('no');
  await page.click('button:has-text("Add note")');
  check(!!(await page.$('#notes-title ~ form [aria-invalid="true"]')), 'a too-short confidential note is rejected');
  await page.getByLabel('Add a confidential note').fill('Checked the prototype link; it works.');
  await page.click('button:has-text("Add note")');
  check((await page.textContent('#notes-title ~ form [role="status"]'))?.includes('cannot be saved yet'), 'notes say plainly that they cannot be saved yet');
  const queue = await page.$$eval('ul[aria-label="Applications by status"] li', (ls) => ls.map((l) => l.textContent.trim()));
  check(queue.length === 5 && queue.every((q) => q.startsWith('0 ')), 'empty queue: every status count is a real 0', queue.join(' | '));
  check(writes.length === 0, 'nothing is sent from the Guild screens', writes.slice(0, 3).join(', '));
  await page.close();
});

// ---------- 7f. UI-1E: profile and privacy, notifications, inbox, settings, help, interface states.
await section('ui-1e profile and privacy', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  const visSelect = (field) => page.getByLabel(`Who can see your ${field}?`);
  const preview = () => page.$$eval('#preview-title ~ dl dt', (ds) => ds.map((d) => d.textContent.trim()));
  await open(page, url('/profile'));
  check((await page.textContent('h1'))?.trim() === 'Your profile' && !!(await page.$('[data-backend-notice]')), '/profile: heading and "kept in this tab" notice');
  const allPrivate = await page.$$eval('select', (ss) => ss.filter((s) => s.id && s.closest('form')).every((s) => s.value === 'private'));
  check(allPrivate && (await page.textContent('aside[aria-labelledby="preview-title"]')).includes('Nothing. Your profile is private to them.'), 'a new profile is private: every field "Only me", others see nothing');
  check(!(await page.textContent('form')).includes('Who can see your name? (optional)'), 'visibility controls carry no misleading "(optional)" marker');
  await page.click('button:has-text("Use my setup answers")');
  check((await page.textContent('header [role="status"]'))?.includes('No setup answers were found'), 'setup answers: says plainly when there are none');
  await page.evaluate(() => sessionStorage.setItem('ceempod:onboarding-draft:v1', JSON.stringify({ displayName: 'Ada', stage: 'working', participation: 'both', interests: ['design'], goal: 'project', time: '3-6' })));
  await page.click('button:has-text("Use my setup answers")');
  check((await page.getByRole('textbox', { name: /^Name/ }).inputValue()) === 'Ada' && (await page.getByRole('checkbox', { name: 'Design and user experience' }).isChecked()), 'setup answers fill the name, areas and participation');
  await page.getByRole('textbox', { name: /^Headline/ }).fill('Learning product design by building');
  await visSelect('headline').selectOption('pods');
  check((await page.evaluate(() => document.activeElement?.textContent?.trim())) === 'Cancel', 'a visibility change asks first, with Cancel focused');
  await page.click('dialog[open] button:has-text("Cancel")');
  check((await visSelect('headline').inputValue()) === 'private', 'cancelling leaves the field private');
  await visSelect('name').selectOption('members');
  const dlg = await page.textContent('dialog[open]');
  check(dlg.includes('Anyone with a Ceempod account') && dlg.includes('make it private again'), 'the confirmation says exactly who will see it', dlg.replace(/\s+/g, ' ').slice(0, 120));
  await page.click('dialog[open] button:has-text("Share with signed-in members")');
  await page.getByRole('radio', { name: 'Any signed-in member' }).check();
  check(JSON.stringify(await preview()) === JSON.stringify(['Name']), 'preview as a signed-in member: only the shared name', JSON.stringify(await preview()));
  await page.getByRole('textbox', { name: /^Link 1/ }).fill('http://example.com/ada');
  await page.click('button:has-text("Save profile")');
  check((await page.textContent('form[aria-label="Edit profile"]')).includes('https://'), 'a non-https link is refused on save');
  await page.getByRole('textbox', { name: /^Link 1/ }).fill('https://example.com/ada');
  await page.click('button:has-text("Save profile")');
  check((await page.textContent('form [role="status"]'))?.includes('Saved in this browser tab'), 'saving says where it was saved');
  await page.reload({ waitUntil: 'networkidle' });
  check((await page.getByRole('textbox', { name: /^Headline/ }).inputValue()) === 'Learning product design by building' && (await visSelect('name').inputValue()) === 'members', 'the profile and its visibility survive a reload');

  await open(page, url('/settings/privacy'));
  const rows = await page.$$eval('ul li', (ls) => ls.map((l) => l.querySelector('p')?.textContent.trim() + ':' + l.querySelector('[class*="chip"]')?.textContent.trim()).filter((x) => !x.startsWith('undefined')));
  check(rows.includes('Name:Signed-in members') && rows.includes('Headline:Only me') && (await page.textContent('main')).includes('1 of 6 parts are shared'), 'privacy settings show the same choices as the profile', rows.join(' | '));
  await page.click('button:has-text("Make everything private")');
  await page.click('dialog[open] button:has-text("Make everything private")');
  check((await page.textContent('main')).includes('Everything is private'), 'Make everything private applies after confirming');
  check((await page.textContent('main')).includes('GAP-21'), 'the audiences are marked provisional (GAP-21)');
  check(writes.length === 0, 'nothing is sent from profile or privacy', writes.slice(0, 3).join(', '));
  await page.close();
});

await section('ui-1e notifications, inbox, settings, help', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  await open(page, url('/settings/notifications'));
  const locked = page.getByRole('checkbox', { name: /^Notices about you/ });
  check((await locked.isChecked()) && (await locked.isDisabled()), 'notices about you are always on');
  await page.getByRole('checkbox', { name: /^Pod activity/ }).uncheck();
  await page.click('button:has-text("Save preferences")');
  await page.reload({ waitUntil: 'networkidle' });
  check(!(await page.getByRole('checkbox', { name: /^Pod activity/ }).isChecked()), 'preferences survive a reload in this tab');
  check((await page.textContent('main')).includes('GAP-26') && !(await page.$('input[type="email"]')), 'email notifications are a marked placeholder (GAP-26), with no email field');

  await open(page, url('/inbox'));
  const tabs = await page.$$eval('[role="tab"]', (ts) => ts.map((t) => t.textContent.trim()));
  check(JSON.stringify(tabs) === JSON.stringify(['Conversations', 'Notifications']), 'Inbox has Conversations and Notifications tabs', tabs.join(', '));
  check(!(await page.$('main textarea, main input[type="text"], main form')), 'no composer: messaging cannot be used, unrestricted or otherwise');
  const inbox = await page.textContent('main');
  check(['GAP-04', 'GAP-15', 'GAP-20'].every((g) => inbox.includes(g)) && inbox.includes('every message can be reported') && inbox.includes('no general admin view'), 'messaging rules and undecided items are stated, not built');
  await page.focus('[role="tab"][aria-selected="true"]');
  await page.keyboard.press('ArrowRight');
  check((await page.textContent('[role="tabpanel"]:not([hidden])'))?.includes('Notifications are not connected yet'), 'the Notifications tab says it is not connected');

  await open(page, url('/settings'));
  const hub = await page.$$eval('main ul a', (as) => as.map((a) => a.getAttribute('href')));
  check(JSON.stringify(hub) === JSON.stringify(['/profile', '/settings/privacy', '/settings/notifications', '/settings/access-log', '/notices', '/help']), 'settings hub links every account page', hub.join(', '));
  for (const [p, text] of [['/settings/access-log', 'You see your own log only'], ['/notices', 'always delivered']]) {
    await open(page, url(p));
    check((await page.textContent('main')).includes(text) && !!(await page.$('[data-backend-notice]')), `${p}: honest state and what will appear`);
  }
  await open(page, url('/help'));
  const faqs = await page.$$('details');
  check(faqs.length === 6, 'help has six questions', String(faqs.length));
  await page.click('details summary >> nth=1');
  check((await page.textContent('details[open]'))?.includes('No. Ceempod is for anyone'), 'questions open and answer plainly (not only for students)');
  check((await page.textContent('main')).includes('GAP-15') && !(await page.$('main form')), 'support is a marked placeholder, with no form');
  check(writes.length === 0, 'nothing is sent from settings, inbox or help', writes.slice(0, 3).join(', '));
  await page.close();
});

await section('ui-1e interface states', async () => {
  const visitor = await newPage(browser, VIEWPORTS.desktop, { signedIn: false });
  await open(visitor, url('/sign-in?reason=expired'));
  check((await visitor.textContent('[role="status"]'))?.includes('Your session ended'), 'sign-in shows the session-ended notice for ?reason=expired');
  await open(visitor, url('/sign-in?reason=%3Cscript%3Ealert(1)%3C%2Fscript%3E'));
  const t = await visitor.textContent('main');
  check(!t.includes('Your session ended') && !t.includes('<script>') && !t.includes('alert(1)'), 'other reason values show nothing and are never echoed');
  await visitor.close();
  const page = await newPage(browser, VIEWPORTS.desktop);
  const menu = await (async () => {
    await open(page, url('/home'));
    await page.click('button:has-text("Account")');
    return page.$$eval('[id] > ul a', (as) => as.map((a) => a.textContent.trim()));
  })();
  check(menu.join('|') === 'Profile|Settings|Privacy settings|Security|Access log|Notices|Help and support', 'account menu includes Settings and Help', menu.join(', '));
  await open(page, url('/design/states'));
  check(!!(await page.$('[aria-busy="true"]')) && !!(await page.$('button:has-text("Try again")')) && (await page.textContent('main')).includes('Your session ended'), 'states preview: loading, error with retry, session ended');
  check(!(await page.textContent('main')).match(/stack|TypeError|at \w+ \(/), 'the error state shows no raw error details');
  await page.close();
});

// ---------- 8. No external font requests anywhere in the app (self-hosted, A1)
await section('fonts', async () => {
  const page = await browser.newPage();
  const ext = [];
  page.on('request', (r) => { if (!r.url().startsWith(server.url)) ext.push(r.url()); });
  for (const p of ['/', '/home', '/design']) await page.goto(url(p), { waitUntil: 'networkidle' });
  const loaded = await page.evaluate(() => [...new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/"/g, '')))].sort().join(', '));
  check(ext.length === 0, 'no requests to any external origin (fonts are self-hosted)', ext.slice(0, 3).join(', '));
  check(loaded.includes('Inter') && loaded.includes('Plus Jakarta Sans'), 'Inter and Plus Jakarta Sans load from /fonts', loaded);
  const font = await fetch(url('/fonts/inter-latin.woff2'));
  check(font.ok && /immutable/.test(font.headers.get('cache-control') || ''), 'font files served with long-lived immutable caching', font.headers.get('cache-control'));
  await page.close();
});

await browser.close(); server.stop();
console.log(`Target: ${TARGET} (${server.url})\n`);
for (const [s, n, d] of results) console.log(`${s.padEnd(5)} ${n}${d ? '  ' + d : ''}`);
console.log(`\n${results.filter((r) => r[0] === 'PASS').length} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
