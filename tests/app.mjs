// Application shell and design-system checks (Phase 2, batches A1–A3). Runs against the Next.js build.
// Usage: npm run build && node tests/app.mjs
import AxeBuilder from '@axe-core/playwright';
import { request as httpRequest } from 'node:http';
import { startServer, newPage, pageFor, launch, open, useTestSession, sessionCookie, signInAs, testPassword, fillName, tickDeclarations, VIEWPORTS, TARGET } from './lib.mjs';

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
  check((await btn.getAttribute('aria-expanded')) === 'true' && links.join('|') === 'Profile|Settings|Privacy settings|Security|Legal|Access log|Notices|Help and support', 'opens with Profile, Settings, Privacy settings, Security, Access log, Notices, Help and support', links.join(', '));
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
  const pages = ['/legal', '/legal/terms', '/legal/accept', '/settings/legal', '/home', '/design', '/settings/privacy', '/sign-in', '/sign-up', '/onboarding', '/design/dashboard', '/discover', '/pods', '/pods/new', '/pods/00000000-0000-4000-8000-000000000001', '/ventures/apply', '/ventures/applications', '/guild', '/design/guild', '/profile', '/settings', '/settings/notifications', '/settings/access-log', '/notices', '/inbox', '/help', '/design/states', '/this-route-does-not-exist'];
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

// ---------- 5b. Skip links appear on focus; no outdated preview notice at any size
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
    // The C1 placeholder ("your account works; Pods, projects and other saved data are not connected yet") is gone:
    // Pods, tasks, notices and Learn now read the member's data, so the shell no longer claims they are not connected.
    const stale = await page.evaluate(() => document.body.innerText.includes('not connected yet'));
    check(!stale, `${name}: no outdated "not connected yet" notice in the app shell or on /home`);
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
  // The browser sends the dialog's close event, which returns focus to the opener, just after the dialog closes.
  const focusBack = await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Open filter sheet').then(() => true, () => false);
  check(focusBack, 'sheet: focus returns to the opener');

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
for (const [p, label] of [['/legal', '/legal'], ['/legal/privacy', '/legal/privacy'], ['/legal/accept', '/legal/accept'], ['/settings/legal', '/settings/legal'], ['/home', '/home'], ['/design', '/design'], ['/settings/access-log', '/settings/access-log'], ['/onboarding', '/onboarding'], ['/sign-up', '/sign-up'], ['/design/dashboard', '/design/dashboard'], ['/discover', '/discover'], ['/pods', '/pods'], ['/pods/new', '/pods/new'], ['/pods/00000000-0000-4000-8000-000000000001', '/pods/[podId]'], ['/ventures/apply', '/ventures/apply'], ['/ventures/applications', '/ventures/applications'], ['/guild', '/guild'], ['/design/guild', '/design/guild'], ['/profile', '/profile'], ['/settings', '/settings'], ['/settings/privacy', '/settings/privacy'], ['/settings/notifications', '/settings/notifications'], ['/inbox', '/inbox'], ['/help', '/help'], ['/notices', '/notices'], ['/design/states', '/design/states']]) {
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
  await fillName(page); // R1: sign-up only
  await tickDeclarations(page); // L2: sign-up only (the test policy fixture is on for this server)
  // Wait for the server's answer (the action POST) and for the form to settle, never for a fixed time.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).origin === new URL(page.url()).origin),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForFunction(() => !document.querySelector('form[aria-busy="true"]'));
};
const rand = () => Math.random().toString(36).slice(2, 10);
/** L2: the three declaration boxes, ticked (versions come from the page's hidden fields). */
const DECLARED = { fullName: 'Ada Example', declare_age: 'yes', declare_terms: 'yes', declare_privacy: 'yes' };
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
  await open(page, url('/sign-up?as=individual'));
  check(!(await page.$('[data-backend-notice]')), 'with the auth service configured, sign-up no longer says accounts are closed');
  check((await page.$$('[data-declarations] input[type="checkbox"]')).length === 3, 'L2: sign-up shows the three declarations (test policy fixture on)');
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
    await open(other, url('/sign-up?as=individual'));
    await signInWith(other, email, testPassword());
    check((await other.textContent('main [role="status"]'))?.trim() === checkEmail && server.stub.mailTo(email) === confirmLink, 'signing up with a used address gets exactly the same answer, and no email', await other.textContent('main'));
    server.stub.setAutoConfirm(true);
    await open(other, url('/sign-up?as=individual'));
    await signInWith(other, email, testPassword());
    check((await other.textContent('main [role="status"]'))?.trim() === checkEmail && !(await other.$('main [role="alert"]')), 'with email confirmation off, a used address still gets no error message (full neutrality needs confirmation on)', await other.textContent('main'));
    await other.close();
  } finally { server.stub.setAutoConfirm(true); }
  await open(page, confirmLink);
  await page.waitForURL('**/onboarding');
  // The stand-in has no database, so onboarding shows its honest unavailable state (the saved flow itself is
  // checked against the real local stack: tests/onboarding-real-supabase.mjs).
  check((await page.textContent('h1'))?.trim() === 'Set up your account', 'the confirmation link signs you in and continues to onboarding');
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
    const signUp = await pageForm('/sign-up?as=individual');
    const upKnown = await (await postForm('/sign-up?as=individual', signUp, { email: known, password: testPassword(), ...DECLARED })).text();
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
  await open(page, url('/sign-up?as=individual'));
  await fillName(page); // R1
  await page.fill('#auth-email', 'ada@example.com');
  await page.fill('#auth-password', 'short');
  await page.click('button[type="submit"]');
  check((await page.evaluate(() => document.activeElement?.id)) === 'auth-password', 'sign-up: a password under 12 characters is rejected and focused');
  await page.click('button:has-text("Show password")');
  check((await page.$eval('#auth-password', (e) => e.type)) === 'text', 'Show password reveals the password');
  check(!(await page.$('main [role="alert"]')), 'browser-side checks run before anything is sent: no server message for invalid input');
  await page.close();
});

await section('c2 onboarding without a data source', async () => {
  // C2 saves onboarding to the account. This suite's auth stand-in has no database, so the page must say
  // plainly that setup could not be loaded, never show an empty form that could overwrite saved answers. The
  // five steps, saving, resume and completion run against the real local stack (tests/onboarding-real-supabase.mjs).
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  await open(page, url('/onboarding'));
  check((await page.textContent('h1'))?.trim() === 'Set up your account', 'signed-in /onboarding with no data source: a page heading');
  check((await page.textContent('main')).includes('Your setup could not be loaded') && (await page.textContent('main')).includes('Nothing is lost'), 'an honest "could not be loaded" state, saying nothing is lost');
  check(!(await page.$('input[name="displayName"]')) && !(await page.$('form')), 'no form is offered when saved answers cannot be read');
  check(writes.length === 0, 'nothing is sent', writes.slice(0, 3).join(', '));
  await page.close();
});

await section('ui-1a dashboard', async () => {
  // /home reads the member's Pods, tasks, notices and Learn through the database. This suite's auth stand-in has no
  // database, so each of those sections must say plainly that it could not be loaded: never an empty list, never a
  // "not connected" placeholder. The populated dashboard runs against the real local stack (tests/pods-real-supabase.mjs).
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  await open(page, url('/home'));
  const main = await page.textContent('main');
  check((await page.textContent('h1'))?.trim() === 'Home', 'signed-in /home: the dashboard heading');
  const failed = await page.$$eval('main h3', (hs) => hs.map((h) => h.textContent.trim()));
  check(['Your Pods could not be loaded', 'Your tasks could not be loaded', 'Your notices could not be loaded'].every((t) => failed.includes(t)), 'with no database, each section says it could not be loaded', failed.join(', '));
  check(!failed.includes('You are not in a Pod yet') && !failed.includes('Find a Pod'), 'a failed read never looks like an empty one, and suggests no Pod step');
  check(!main.includes('not connected yet'), 'no "not connected yet" placeholder on the dashboard');
  check(writes.length === 0, 'nothing is sent from the browser', writes.slice(0, 3).join(', '));
  await open(page, url('/design/dashboard'));
  const panels = await page.$$eval('main section[aria-labelledby] > div > h2, main section[aria-labelledby] > h2', (hs) => hs.map((h) => h.textContent.trim()));
  check(['Your next steps', 'Your Pods', 'Assigned to you', 'Notices', 'Learning'].every((t) => panels.includes(t)), 'signed-in dashboard: next steps and its four sections', panels.join(', '));
  check(!['Projects', 'Coming up', 'Recent activity', 'Progress'].some((t) => panels.includes(t)), 'no section for data Ceempod does not have');
  const empties = await page.$$eval('main h3', (hs) => hs.map((h) => h.textContent.trim()));
  const expected = ['You are not in a Pod yet', 'Nothing assigned to you', 'No notices', 'No learning goal yet'];
  check(expected.every((t) => empties.includes(t)), 'every empty section explains itself', empties.join(', '));
  check(empties.includes('Find a Pod') && empties.includes('Set a learning goal'), 'a member with no Pod is shown how to find one, and how to set a goal');
  const text = await page.textContent('main');
  check(!/\d+\s*%|\b\d+\s+(members?|tasks?|projects?|pods?|hours?)\b/i.test(text), 'no invented statistics on the empty dashboard');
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

// ---------- 7c. E2a: Discover, My Pods, Start a Pod and a Pod page read and write through the database. This
// suite's auth stand-in has no database, so each page must say plainly that it could not be loaded (or saved) and
// never show invented Pods. Creating, joining, deciding, leaving and the members-only 404 run against the real
// local stack (tests/pods-real-supabase.mjs; database rules in supabase/tests/database/120).
await section('e2a discover and my pods without a data source', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  await open(page, url('/discover'));
  check((await page.textContent('h1'))?.trim() === 'Discover', '/discover has its own page heading');
  const cur = await page.$eval('nav[aria-label="Main"] a[aria-current="page"]', (a) => a.textContent.trim());
  check(cur === 'Discover', 'Discover is the current destination', cur);
  const main = await page.textContent('main');
  check(main.includes('Pods could not be loaded') && main.includes('Nothing is lost') && !(await page.$('[data-pod-card]')), 'no data source: an honest "could not be loaded" state, no example Pods');
  check(!/fits you|suggested for you/i.test(main), 'no suggestions or fit labels (R-19)');
  await page.getByLabel('Focus skill').selectOption('design');
  await page.getByRole('checkbox', { name: 'Include Pods with no open seats' }).check();
  await Promise.all([page.waitForURL(/skill=design/), page.click('button:has-text("Show Pods")')]);
  check(page.url().includes('full=1') && (await page.getByLabel('Focus skill').inputValue()) === 'design', 'filters are a plain GET form: the address keeps them and the form shows them', page.url());
  await open(page, url('/discover?skill=not-a-skill&time=x'));
  check((await page.getByLabel('Focus skill').inputValue()) === '', 'an unknown filter value is ignored');
  // C2.2: the filter offers the whole catalogue, and a filter by a newer skill is kept.
  const filterSkills = await page.$$eval('select[name="skill"] option', (os) => os.map((o) => o.value).filter(Boolean));
  check(filterSkills.length === 10 && filterSkills.at(-2) === 'product' && filterSkills.at(-1) === 'business', 'C2.2: Discover filters by all 10 catalogue skills', filterSkills.join(','));
  await open(page, url('/discover?skill=business'));
  check((await page.getByLabel('Focus skill').inputValue()) === 'business', 'C2.2: a Business filter is kept');
  check((await page.$eval('main a[href="/pods/new"]', (a) => a.textContent.trim())) === 'Start a Pod', 'Discover offers to start a Pod');
  check((await page.$$eval('main ol li', (l) => l.length)) === 3, 'How Pods form: three steps');
  await open(page, url('/pods'));
  const mine = await page.textContent('main');
  check((await page.textContent('h1'))?.trim() === 'My Pods' && mine.includes('Your Pods could not be loaded'), '/pods: heading and an honest "could not be loaded" state');
  const links = await page.$$eval('main header a', (as) => as.map((a) => [a.textContent.trim(), a.getAttribute('href')]));
  check(JSON.stringify(links) === JSON.stringify([['Find a Pod', '/discover'], ['Start a Pod', '/pods/new']]), 'My Pods offers Find a Pod and Start a Pod', JSON.stringify(links));
  check(writes.length === 0, 'nothing is sent while browsing', writes.slice(0, 3).join(', '));
  await page.close();
});

await section('e2a pod page routes', async () => {
  for (const bad of ['/pods/BAD_ID', '/pods/a%20b', '/pods/-lead', '/pods/design-pod-1']) {
    const r = await authedFetch(bad);
    check(r.status === 404, `malformed Pod id is 404 (${bad})`, String(r.status));
  }
  const r = await authedFetch('/pods/00000000-0000-4000-8000-000000000001');
  const html = await r.text();
  check(r.status === 200 && html.includes('This Pod could not be loaded') && !html.includes('data-pod-members'), 'a well-formed Pod id with no data source: an honest "could not be loaded" state, nothing shown');
});

await section('e2a start a pod (phone width)', async () => {
  const page = await newPage(browser, VIEWPORTS.mobile);
  await open(page, url('/pods/new'));
  check((await page.textContent('h1'))?.trim() === 'Start a Pod', 'Start a Pod has its own heading');
  await page.click('button:has-text("Create Pod")');
  await page.waitForSelector('[data-pod-result]');
  const errs = await page.textContent('main');
  check(errs.includes('Give the Pod a name.') && errs.includes('Choose 1 to 3 focus skills.') && errs.includes('Choose the weekly time.'), 'missing answers are named next to their fields');
  await page.getByLabel('Pod name').fill('Accessible maps');
  await page.getByLabel('What will the Pod work on?').fill('too short');
  for (const n of ['Writing', 'Design', 'Data']) await page.getByRole('checkbox', { name: n, exact: true }).check();
  check(await page.getByRole('checkbox', { name: 'Research', exact: true }).isDisabled(), 'a fourth focus skill cannot be chosen');
  check((await page.getByRole('checkbox', { name: 'Product management', exact: true }).count()) === 1 &&
    (await page.getByRole('checkbox', { name: 'Business and entrepreneurship', exact: true }).count()) === 1,
    'C2.2: Product management and Business and entrepreneurship are focus skills');
  await page.getByRole('radio', { name: '3 to 6 hours a week' }).check();
  await page.getByRole('radio', { name: 'A weekly check-in' }).check();
  await page.click('button:has-text("Create Pod")');
  await page.waitForFunction(() => document.querySelector('main')?.textContent.includes('in at least 20 characters'));
  check((await page.getByLabel('Pod name').inputValue()) === 'Accessible maps', 'a short purpose is rejected and the answers are kept');
  await page.getByLabel('What will the Pod work on?').fill('Build a city map app that works well with screen readers.');
  await page.click('button:has-text("Create Pod")');
  // The answer replaces the "check it" message; with no data source it must be an error, never a fake success.
  await page
    .waitForFunction(() => { const t = document.querySelector('[data-pod-result]')?.textContent ?? ''; return t && !t.includes('Check it and try again'); }, null, { timeout: 15000 })
    .catch(() => {});
  const res = await page.evaluate(() => { const r = document.querySelector('[data-pod-result]'); return { role: r?.getAttribute('role') ?? '', text: r?.textContent?.trim() ?? '' }; });
  check(new URL(page.url()).pathname === '/pods/new' && res.role === 'alert' && /could not be saved|Too many changes/.test(res.text) && !res.text.includes('Check it'),
    'with no data source the Pod is not created and the page says so (no fake success)', `${new URL(page.url()).pathname}: ${res.role} "${res.text}"`);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  check(sw <= 390, 'no horizontal overflow at 390px', `scrollWidth ${sw}`);
  const ax = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  check(ax.violations.length === 0, 'axe: Start a Pod has no violations', ax.violations.map((x) => `${x.id} (${x.impact})`).join(', '));
  await page.close();
});

await section('ui-1b responsive', async () => {
  for (const w of [320, 390, 768, 1024, 1440]) {
    const page = await newPage(browser, { width: w, height: 900 });
    for (const p of ['/discover', '/pods', '/pods/new', '/pods/00000000-0000-4000-8000-000000000001', '/pods/00000000-0000-4000-8000-000000000001?tab=tasks', '/pods/00000000-0000-4000-8000-000000000001?tab=check-ins', '/ventures/apply', '/ventures/applications', '/guild', '/design/guild', '/profile', '/settings', '/settings/privacy', '/settings/notifications', '/inbox', '/help']) {
      await open(page, url(p));
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      check(sw <= w, `no horizontal overflow on ${p} at ${w}px`, `scrollWidth ${sw}`);
    }
    await page.close();
  }
});

// ---------- 7d. E2b: the Pod workspace (Overview, Tasks, Check-ins) reads and writes through the database. With this
// suite's auth stand-in there is no database, so every tab must say plainly that the Pod could not be loaded and show
// no board or form. Tasks, moves by keyboard, check-ins and the members-only 404 run against the real local stack
// (tests/workspace-real-supabase.mjs; database rules in supabase/tests/database/125). The UI-1C planner is retired (W-10).
await section('e2b workspace without a data source', async () => {
  const id = '00000000-0000-4000-8000-000000000001';
  for (const tab of ['overview', 'tasks', 'check-ins']) {
    const r = await authedFetch(`/pods/${id}?tab=${tab}`);
    const html = await r.text();
    check(r.status === 200 && html.includes('This Pod could not be loaded') && !html.includes('data-column') && !html.includes('data-check-in-form'),
      `workspace ${tab} tab with no data source: an honest "could not be loaded" state, no board or form`);
  }
  const old = await authedFetch(`/pods/${id}/project`, { redirect: 'manual' });
  check([303, 307, 308].includes(old.status) && (old.headers.get('location') ?? '').endsWith(`/pods/${id}?tab=tasks`),
    "the retired project route goes to the Pod's Tasks tab (W-10)", `${old.status} ${old.headers.get('location')}`);
  for (const bad of ['/pods/BAD_ID/project', '/pods/-x/project']) check((await authedFetch(bad)).status === 404, `malformed Pod id is 404 (${bad})`);
  check((await authedFetch('/pods/plan')).status === 404, 'the retired planner page is gone (W-10)');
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
  check((await h1()) === 'Your venture', 'application starts with the venture step');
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
  check(writes.length === 0, 'nothing is sent before Submit: no non-GET requests while filling in', writes.slice(0, 3).join(', '));
  // E1: Submit sends the application. This suite's auth stand-in has no database, so sending fails honestly and
  // the answers stay on screen; sending, Guild review and resubmission run against the real local stack
  // (tests/ventures-real-supabase.mjs; database rules in supabase/tests/database/150).
  await page.click('button:has-text("Submit application")');
  await page.waitForFunction(() => document.querySelector('#app-errors')?.textContent?.includes('Nothing was lost'), null, { timeout: 15000 });
  check((await h1()) === 'Review and submit' && (await page.textContent('#app-errors')).includes('Not sent'), 'without a data source, Submit says plainly it was not sent and keeps the answers');
  check(writes.length === 1, 'Submit sends exactly one request', writes.slice(0, 3).join(', '));
  await page.close();
});

await section('ui-1d my applications and Guild gate', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  await open(page, url('/ventures/applications'));
  check((await page.textContent('h1'))?.trim() === 'My applications' && !!(await page.$('[data-backend-notice]')) && !!(await page.$('#guide-title')), 'My applications: honest "could not be loaded" notice and the status guide');
  const statuses = await page.$$eval('#guide-title + ol li', (ls) => ls.length);
  check(statuses === 5, 'what happens next: all five statuses are explained');
  for (const p of ['/guild', '/guild/applications/00000000-0000-4000-8000-000000000001']) {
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
await section('c3 profile and privacy without a data source', async () => {
  // C3 saves the profile and its visibility to the account. This suite's auth stand-in has no database, so
  // both pages must say plainly that the profile could not be loaded, never show an empty form that could be
  // saved over it. Editing, sharing, confirmation, preview and history run against the real local stack
  // (tests/profile-real-supabase.mjs; database rules in supabase/tests/database/095).
  const page = await newPage(browser, VIEWPORTS.desktop);
  const writes = trackWrites(page);
  for (const [p, title] of [['/profile', 'Your profile'], ['/settings/privacy', 'Privacy settings']]) {
    await open(page, url(p));
    const main = await page.textContent('main');
    check((await page.textContent('h1'))?.trim() === title && main.includes('Your profile could not be loaded') && main.includes('Nothing is lost'), `${p} with no data source: heading and an honest "could not be loaded" state`);
    check(!(await page.$('main form')) && !(await page.$('main select')), `${p}: no form or visibility control when the profile cannot be read`);
  }
  // D1: Learn reads the member's goals from the database, so it says plainly that they could not be loaded
  // (the goal and evidence flows run against the real local stack: tests/learn-real-supabase.mjs).
  await open(page, url('/learn'));
  const learn = await page.textContent('main');
  check((await page.textContent('h1'))?.trim() === 'Learn' && learn.includes('Your goals could not be loaded') && !(await page.$('main form')), '/learn with no data source: an honest "could not be loaded" state, no form');
  check(writes.length === 0, 'nothing is sent', writes.slice(0, 3).join(', '));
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

  // Fa: the Inbox reads the database. With this suite's auth stand-in it must say plainly that conversations could
  // not be loaded, and show no composer. Messaging runs against the real local stack (tests/messaging-real-supabase.mjs;
  // database rules in supabase/tests/database/130).
  await open(page, url('/inbox'));
  const inbox = await page.textContent('main');
  check((await page.textContent('h1'))?.trim() === 'Inbox' && inbox.includes('Your conversations could not be loaded') && !(await page.$('main textarea')),
    '/inbox with no data source: an honest "could not be loaded" state, no composer');
  const conv = await authedFetch('/inbox/00000000-0000-4000-8000-000000000001');
  const convHtml = await conv.text();
  check(conv.status === 200 && convHtml.includes('This conversation could not be loaded') && !convHtml.includes('data-composer'),
    'a conversation with no data source: an honest "could not be loaded" state, no composer');
  for (const bad of ['/inbox/BAD_ID', '/inbox/-x']) check((await authedFetch(bad)).status === 404, `malformed conversation id is 404 (${bad})`);

  await open(page, url('/settings'));
  const hub = await page.$$eval('main ul a', (as) => as.map((a) => a.getAttribute('href')));
  check(JSON.stringify(hub) === JSON.stringify(['/profile', '/settings/privacy', '/settings/notifications', '/settings/access-log', '/notices', '/settings/legal', '/settings/close-account', '/help']), 'settings hub links every account page', hub.join(', '));
  // C4: the access log reads the database; this suite's stand-in has none, so it must say it could not be
  // loaded (the log itself is checked against the real local stack: tests/profile-real-supabase.mjs, PR-6, PR-7).
  await open(page, url('/settings/access-log'));
  const log = await page.textContent('main');
  check(log.includes('You see your own log only') && log.includes('Your access log could not be loaded') && log.includes('no export or copy'), '/settings/access-log with no data source: honest state, own log only, no export');
  await open(page, url('/notices'));
  check((await page.textContent('main')).includes('always delivered') && !!(await page.$('[data-backend-notice]')), '/notices: honest state and what will appear');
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
  check(menu.join('|') === 'Profile|Settings|Privacy settings|Security|Legal|Access log|Notices|Help and support', 'account menu includes Settings and Help', menu.join(', '));
  await open(page, url('/design/states'));
  check(!!(await page.$('[aria-busy="true"]')) && !!(await page.$('button:has-text("Try again")')) && (await page.textContent('main')).includes('Your session ended'), 'states preview: loading, error with retry, session ended');
  check(!(await page.textContent('main')).match(/stack|TypeError|at \w+ \(/), 'the error state shows no raw error details');
  await page.close();
});

// ---------- 8. No external font requests anywhere in the app (self-hosted, A1)
// ---------- 7g. L1: policy publishing. Public pages, one source of truth, honest until the approved texts are added.
await section('l1 policy pages', async () => {
  // The REAL registry (test policy fixture off): nothing is published, so every page is honest about it and sign-up
  // is closed (L2, fail closed). A second server, so the rest of the suite keeps the fixture.
  const real = await startServer(3105, { policies: 'real' });
  const url = (p) => real.url + p;
  try {
  const POLICIES = [
    ['/legal/terms', 'Terms of Service'],
    ['/legal/privacy', 'Privacy Policy'],
    ['/legal/age-eligibility', 'Age and Eligibility Policy'],
    ['/legal/data-retention', 'Data Retention and Erasure Policy'],
    ['/legal/community-safety', 'Community and Safety Policy'],
  ];
  const page = await visitorPage();
  await open(page, url('/legal'));
  check((await page.textContent('h1'))?.trim() === 'Ceempod policies', '/legal: readable without signing in');
  const cards = await page.$$eval('[data-policy]', (as) => as.map((a) => a.getAttribute('href')));
  check(JSON.stringify(cards) === JSON.stringify(POLICIES.map((p) => p[0])), '/legal lists the five policies in order', cards.join(', '));
  check(!!(await page.$('[data-policy-status="unpublished"]')), '/legal says plainly that the approved texts are not published yet');
  for (const [p, title] of POLICIES) {
    const res = await fetch(url(p));
    const html = await res.text();
    const robots = /<meta name="robots" content="noindex/.test(html);
    check(res.status === 200 && html.includes(title) && html.includes('Not yet published') && robots && !/<form/i.test(html),
      `${p}: public, titled, honestly "not yet published", not indexed, no form`);
    check(['Version', 'Effective'].every((w) => !html.includes(`<dt>${w}</dt>`)), `${p}: no version or date is shown for text that is not published`);
  }
  // The registered working drafts (Terms, Privacy, Age, Retention 1.0; Community and Safety 0.1) must not leak: none
  // of their wording appears anywhere.
  const DRAFT_PHRASES = ['Ceempod is restricted to individuals aged 18 or older at launch', 'Ceempod is an 18+ platform at launch', 'PROPOSED RETENTION APPROACH', 'Founder-approved working draft', 'Founder-review draft', 'Founder review —', 'Ceempod is built around collaborative, project-based learning', 'is committed to protecting the privacy, personal data'];
  const leaks = [];
  for (const p of ['/legal', ...POLICIES.map((x) => x[0]), '/legal/terms?version=1.0', '/legal/privacy?version=1.0', '/legal/age-eligibility?version=1.0', '/legal/data-retention?version=1.0', '/legal/community-safety?version=0.1', '/sign-up']) {
    const html = await (await fetch(url(p))).text();
    for (const phrase of DRAFT_PHRASES) if (html.includes(phrase)) leaks.push(`${p}: ${phrase}`);
  }
  check(leaks.length === 0, 'no working-draft text is shown on any public page or by ?version= (drafts are registered, not published)', leaks.join(' | '));
  for (const [slug, v] of [['privacy', '1.0'], ['age-eligibility', '1.0'], ['data-retention', '1.0'], ['community-safety', '0.1']])
    check((await fetch(url(`/legal/${slug}?version=${v}`))).status === 404, `/legal/${slug}?version=${v}: the registered draft is 404`);
  await open(page, url('/legal/terms'));
  const related = await page.$$eval('#related-title + ul a', (as) => as.map((a) => a.getAttribute('href')));
  check(related.length === 5 && related.includes('/legal') && !related.includes('/legal/terms'), 'a policy page links to the other four and to all policies', related.join(', '));
  check((await fetch(url('/legal/cookies'))).status === 404, 'an unknown policy is 404');
  check((await fetch(url('/legal/terms?version=1.0'))).status === 404, 'an unknown version is 404 (no draft or invented version is reachable)');
  await open(page, url('/sign-up'));
  const signUpLinks = await page.$$eval('[data-signup-policies] a', (as) => as.map((a) => a.getAttribute('href')));
  check(JSON.stringify(signUpLinks) === JSON.stringify(['/legal/terms', '/legal/privacy', '/legal/age-eligibility', '/legal']), 'sign-up links to the Terms, Privacy and Age policies', signUpLinks.join(', '));
  check(((await page.textContent('[data-signup-closed]')) ?? '').includes('Sign-up is not open yet') && !(await page.$('#auth-email')) && !(await page.$('[data-declarations]')),
    'L2 fail closed: with the required policies unpublished, sign-up is closed (no form, no declarations)');
  check(!!(await page.$('footer a[href="/legal"]')), 'the sign-in and sign-up frame links to the policies');
  await page.close();
  const r = await fetch(url('/settings/legal'), { redirect: 'manual' });
  check(r.status >= 300 && r.status < 400 && (r.headers.get('location') ?? '').includes('/sign-in'), '/settings/legal needs a session');
  } finally {
    real.stop();
  }
});

await section('l2 sign-up declarations', async () => {
  // With the TEST policy fixture on (versions 0.1 of the Terms, Privacy and Age policies; never a real policy).
  const LABELS = [
    'I confirm that I am 18 years of age or older.',
    'I have read and agree to Ceempod’s Terms of Service.',
    'I have read Ceempod’s Privacy Policy and understand how my personal data is processed.',
  ];
  const page = await visitorPage();
  await open(page, url('/sign-up?as=individual'));
  const labels = await page.$$eval('[data-declarations] label', (ls) => ls.map((l) => l.textContent.trim()));
  check(JSON.stringify(labels) === JSON.stringify(LABELS), 'L2: three separate declarations, word for word', labels.join(' | '));
  const ticked = await page.$$eval('[data-declarations] input[type="checkbox"]', (bs) => bs.map((b) => b.checked));
  check(ticked.length === 3 && ticked.every((t) => !t), 'L2: none is ticked for you');
  const links = await page.$$eval('[data-declarations] a', (as) => as.map((a) => a.getAttribute('href')));
  check(JSON.stringify(links) === JSON.stringify(['/legal/age-eligibility?version=0.1', '/legal/terms?version=0.1', '/legal/privacy?version=0.1']),
    'L2: each policy is linked with the version in force', links.join(', '));

  // In the browser: a box left unticked stops the form, with a message for each, and nothing is sent.
  const email = `decl-${rand()}@example.test`;
  await fillName(page); // R1
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', testPassword());
  await page.check('input[name="declare_age"]');
  await page.click('button[type="submit"]');
  const errs = await page.$$eval('[data-declarations] [id$="-error"]', (ps) => ps.map((p) => p.id));
  check(JSON.stringify(errs) === JSON.stringify(['declare_terms-error', 'declare_privacy-error']) && !server.stub.mailTo(email),
    'L2: each unticked declaration gets its own message; no account email is sent', errs.join(', '));
  check((await page.evaluate(() => document.activeElement?.getAttribute('name'))) === 'declare_terms', 'L2: focus moves to the first unticked declaration');

  // On the server: a direct request cannot skip the declarations or use a version that is no longer in force.
  const form = await pageForm('/sign-up?as=individual');
  const direct = `direct-${rand()}@example.test`;
  const none = await (await postForm('/sign-up?as=individual', form, { email: direct, password: testPassword() })).text();
  check(none.includes('Agree to the Terms of Service') && !none.includes('Check your email') && !server.stub.mailTo(direct),
    'L2 server side: a direct POST without the declarations creates no account');
  const forged = await (await postForm('/sign-up?as=individual', form, { email: direct, password: testPassword(), declare_age: 'on', declare_terms: 'on', declare_privacy: 'on' })).text();
  check(!forged.includes('Check your email') && !server.stub.mailTo(direct), 'L2 server side: only the form\'s own "yes" counts as ticked');
  const staleForm = form.map(([n, v]) => [n, n === 'version_terms' ? '0.0' : v]);
  const stale = await (await postForm('/sign-up?as=individual', staleForm, { email: direct, password: testPassword(), ...DECLARED })).text();
  check(stale.includes('A policy changed') && !server.stub.mailTo(direct), 'L2 server side: a version that is not in force is refused');
  // R1: email confirmation switched off in Supabase is refused, never a way in.
  const offRes = await postForm('/sign-up?as=individual', form, { email: `off-${direct}`, password: testPassword(), ...DECLARED });
  check(offRes.status === 200 && !(await offRes.text()).includes('Check your email') && !(offRes.headers.get('set-cookie') ?? '').match(/auth-token=[^;]{20}/),
    'R1: if the auth service returns a session at sign-up (confirmation off), it is refused');
  server.stub.setAutoConfirm(false);
  const okRes = await postForm('/sign-up?as=individual', form, { email: direct, password: testPassword(), ...DECLARED });
  const ok = await okRes.text();
  server.stub.setAutoConfirm(true);
  check(ok.includes('Check your email'), 'L2: with the three declarations, sign-up goes ahead (they are recorded after the email is confirmed)',
    `${okRes.status} ${okRes.headers.get('location') ?? ''} ${['Too many attempts', 'not open', 'Agree to', 'policy changed'].filter((k) => ok.includes(k)).join(', ')}`);
  await page.close();

  // Existing members: the confirmation page; the app is not blocked when the status cannot be read (no database here:
  // the database itself refuses member actions without the declarations).
  const member = await newPage(browser, VIEWPORTS.desktop);
  await open(member, url('/legal/accept'));
  check((await member.textContent('h1'))?.trim() === 'Confirm your declarations' && (await member.$$('[data-accept-form] input[type="checkbox"]')).length === 3,
    '/legal/accept: the three declarations for an existing member');
  const robots = await member.$eval('meta[name="robots"]', (m) => m.getAttribute('content')).catch(() => '');
  check(/noindex/.test(robots), '/legal/accept is not indexed', robots);
  await open(member, url('/home'));
  check(new URL(member.url()).pathname === '/home', 'the app is not blocked when the declaration status cannot be read (the database enforces)');
  await member.close();
});

await section('l1 settings legal', async () => {
  const page = await newPage(browser, VIEWPORTS.desktop);
  await open(page, url('/settings/legal'));
  check((await page.textContent('h1'))?.trim() === 'Legal', '/settings/legal: heading');
  const rows = await page.$$eval('[data-policy]', (ls) => ls.map((l) => l.getAttribute('data-policy')));
  check(rows.join(',') === 'terms,privacy,age_eligibility,data_retention,community_safety', '/settings/legal shows the five policies', rows.join(','));
  const text = await page.textContent('main');
  // L2: the member's own declaration records. The stand-in has no database, so they honestly "could not be checked";
  // the two policies that ask for no declaration say so.
  check(text.includes('recorded on your account') && (text.match(/Your declaration: could not be checked just now/g) ?? []).length === 3
    && (text.match(/No declaration is asked for this policy/g) ?? []).length === 2,
    'L2: declaration records per policy (three that ask for one; honest when they cannot be read)');
  await open(page, url('/settings'));
  check(!!(await page.$('a[href="/settings/legal"]')), 'the settings hub links to Legal');
  await page.close();
});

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
