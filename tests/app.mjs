// Application shell and design-system checks (Phase 2, batches A1–A3). Runs against the Next.js build.
// Usage: npm run build && node tests/app.mjs
import AxeBuilder from '@axe-core/playwright';
import { startServer, newPage, launch, open, VIEWPORTS, TARGET } from './lib.mjs';

if (TARGET !== 'next') { console.log('tests/app.mjs applies to the Next.js app only (TARGET=next).'); process.exit(0); }

const results = []; let failures = 0;
const pass = (n, d = '') => results.push(['PASS', n, d]);
const fail = (n, d = '') => { failures++; results.push(['FAIL', n, d]); };
const check = (ok, n, d = '') => (ok ? pass(n, d) : fail(n, d));
async function section(name, fn) { try { await fn(); } catch (e) { fail(`${name} (step could not complete)`, String(e.message).split('\n')[0]); } }

const server = await startServer(3103);
const browser = await launch();
const url = (p) => server.url + p;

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
  check((await btn.getAttribute('aria-expanded')) === 'true' && links.join('|') === 'Profile|Privacy settings|Access log|Notices', 'opens with Profile, Privacy settings, Access log, Notices', links.join(', '));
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
  const pages = ['/home', '/design', '/settings/privacy', '/sign-in', '/this-route-does-not-exist'];
  for (const [p, vp] of pages.flatMap((p) => [[p, VIEWPORTS.desktop], [p, VIEWPORTS.mobile]])) {
    const page = await newPage(browser, vp);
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
    const page = await newPage(browser, VIEWPORTS.desktop);
    await open(page, url(p));
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => { const a = document.activeElement; const b = a.getBoundingClientRect(); return { text: a.textContent.trim(), w: b.width, h: b.height, top: b.top }; });
    check(r.text === 'Skip to main content' && r.w > 40 && r.h > 20 && r.top >= 0, `${p}: skip link is the first stop and visible when focused`, `${Math.round(r.w)}x${Math.round(r.h)} at top ${Math.round(r.top)}`);
    await page.close();
  }
  for (const [name, vp] of Object.entries(VIEWPORTS)) {
    const page = await newPage(browser, vp);
    await open(page, url('/home'));
    const shown = await page.evaluate(() => [...document.querySelectorAll('p')].filter((p) => p.textContent.includes('Nothing here is functional yet') && p.offsetParent && p.getBoundingClientRect().height > 0).length);
    check(shown === 1, `${name}: exactly one "nothing is functional yet" notice is visible`, `${shown} visible`);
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
  const page = await newPage(browser, vp);
  await open(page, url(p));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  await page.close();
  const v = r.violations;
  check(v.length === 0, `axe ${label}: no violations`, v.map((x) => `${x.id} (${x.impact}, ${x.nodes.length})`).join(', '));
};
for (const [p, label] of [['/home', '/home'], ['/design', '/design'], ['/settings/access-log', '/settings/access-log'], ['/onboarding', '/onboarding']]) {
  await section(`axe ${p}`, () => axeRun(p, VIEWPORTS.desktop, `${label} @1440`));
  await section(`axe ${p} mobile`, () => axeRun(p, VIEWPORTS.mobile, `${label} @390`));
}
await section('axe /home tablet', () => axeRun('/home', VIEWPORTS.tablet, '/home @768'));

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
