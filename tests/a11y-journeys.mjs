// K release readiness: WCAG 2.2 AA checks along real user journeys, against the production build and the local
// auth stand-in (no database: journeys that need one are checked in the real-stack browser checks in CI).
// axe (wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa) runs at each state, not only on first load, plus three checks
// axe cannot do alone: visible focus (2.4.7), focus not hidden behind the sticky header (2.4.11) and text spacing
// (1.4.12). BROWSER=chromium|webkit|firefox; an engine that cannot start is UNAVAILABLE, never passed.
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as playwright from 'playwright';
import { VIEWPORTS, root, signInAs, startServer, testPassword, fillName, tickDeclarations, useTestSession } from './lib.mjs';

const ENGINE = process.env.BROWSER || 'chromium';
const results = [];
const record = (id, ok, evidence = '') => {
  results.push({ id, status: ok ? 'pass' : 'fail', evidence });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${ENGINE}] ${id}${evidence ? `  ${evidence}` : ''}`);
};
const finish = (extra = {}) => {
  mkdirSync(join(root, 'test-results'), { recursive: true });
  writeFileSync(join(root, 'test-results', `a11y-${ENGINE}.json`), JSON.stringify({ engine: ENGINE, ranAt: new Date().toISOString(), ...extra, results }, null, 2));
};

let browser;
try {
  browser = await playwright[ENGINE].launch();
} catch (e) {
  console.log(`UNAVAILABLE  [${ENGINE}] the browser cannot start here: ${String(e?.message).split('\n')[0]}`);
  finish({ unavailable: true });
  process.exit(0);
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
async function axe(page, label) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const v = r.violations.map((x) => `${x.id} (${x.impact}): ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`);
  record(`axe ${label}`, v.length === 0, v.slice(0, 4).join(' | '));
}

/** A page that redirected (to sign-in, say) must never be recorded as the page that was asked for. */
const mustBeAt = (page, p) => {
  const at = new URL(page.url()).pathname;
  if (at !== p) throw new Error(`${p} opened ${at} in ${ENGINE}`);
};

const server = await startServer(3111);
let state;
const ctx = async (signedIn, extra = {}) => {
  // Reduced motion, as in the app suite: axe must see settled colours, not a 150 ms transition frame.
  const c = await browser.newContext({ viewport: VIEWPORTS.desktop, reducedMotion: 'reduce', ...(signedIn ? { storageState: state } : {}), ...extra });
  return c.newPage();
};
try {
  const session = await useTestSession(browser, server);
  state = session?.state;

  // Sign-in: empty submit, then a wrong password.
  let page = await ctx(false);
  await page.goto(server.url + '/sign-in', { waitUntil: 'networkidle' });
  await page.click('button[type="submit"]');
  await page.waitForTimeout(300);
  await axe(page, 'sign-in: empty submit (field errors)');
  server.stub.createUser('a11y@example.test', testPassword());
  await page.fill('#auth-email', 'a11y@example.test');
  await page.fill('#auth-password', 'not-the-password-1');
  await page.click('button[type="submit"]');
  await page.waitForSelector('main [role="alert"]', { timeout: 15000 });
  await axe(page, 'sign-in: wrong password (alert)');
  await page.context().close();

  // Sign-up and forgot password: validation and the neutral confirmation.
  server.stub.setAutoConfirm(false);
  try {
    page = await ctx(false);
    await page.goto(server.url + '/sign-up', { waitUntil: 'networkidle' });
    await axe(page, 'sign-up: how would you like to join');
    await page.goto(server.url + '/sign-up?as=organisation', { waitUntil: 'networkidle' });
    await page.click('button[type="submit"]');
    await page.waitForSelector('#reg-orgName[aria-invalid="true"]');
    await axe(page, 'sign-up: organisation form with every field missing');
    await page.goto(server.url + '/sign-up?as=individual', { waitUntil: 'networkidle' });
    await page.fill('#auth-email', 'not-an-email');
    await page.fill('#auth-password', 'short');
    await page.click('button[type="submit"]');
    await page.waitForTimeout(300);
    await axe(page, 'sign-up: invalid email and short password (declarations unticked)');
    await page.fill('#auth-email', `a11y-up-${Date.now()}@example.test`);
    await page.fill('#auth-password', testPassword());
    await fillName(page); // R1
    await tickDeclarations(page); // L2 (the test policy fixture is on for this server)
    await page.click('button[type="submit"]');
    await page.waitForSelector('main [role="status"]', { timeout: 15000 });
    // Dynamic metadata can stream after the form's confirmation state, especially in WebKit.
    await page.waitForFunction(() => document.title.trim().length > 0, null, { timeout: 15000 });
    await axe(page, 'sign-up: check your email');
    await page.goto(server.url + '/forgot-password', { waitUntil: 'networkidle' });
    await page.fill('#reset-email', 'someone@example.test');
    await page.click('button[type="submit"]');
    await page.waitForSelector('[role="status"]', { timeout: 15000 });
    // As above: the title can stream in after the confirmation.
    await page.waitForFunction(() => document.title.trim().length > 0, null, { timeout: 15000 });
    await axe(page, 'forgot password: neutral confirmation');
    await page.context().close();
  } finally {
    server.stub.setAutoConfirm(true);
  }

  // Refresh the shared test session immediately before protected journeys.
  const ventureSession = await signInAs(browser, server, 'member@example.test');
  state = ventureSession.state;

  // Venture application: every step, the error summary and the "not sent" state (no database here).
  page = await ctx(true);
  await page.goto(server.url + '/ventures/apply', { waitUntil: 'networkidle' });
  try {
    await page.waitForSelector('h1#app-step-title', { timeout: 15000 });
  } catch (error) {
    const diagnostic = await page.evaluate(() => ({ title: document.title, url: location.href, heading: document.querySelector('main h1')?.textContent ?? null, body: document.querySelector('main')?.textContent?.slice(0, 500) ?? document.body.textContent?.slice(0, 500) }));
    const cookieNames = (await page.context().cookies(server.url)).map((cookie) => ({ name: cookie.name, httpOnly: cookie.httpOnly, secure: cookie.secure, sameSite: cookie.sameSite }));
    const authRequests = server.stub.requests().slice(-30);
    throw new Error(`venture application did not render in ${ENGINE}: ${JSON.stringify({ diagnostic, cookieNames, authRequests })}; ${String(error)}`);
  }
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.waitForSelector('#app-errors');
  await axe(page, 'venture step 1: error summary');
  await page.getByLabel('Venture name').fill('Map for all');
  await page.getByLabel('One-sentence summary').fill('Accessible city maps that work with screen readers.');
  await page.getByRole('checkbox', { name: 'Software development' }).check();
  await page.click('button:has-text("Continue")');
  await axe(page, 'venture step 2');
  await page.getByLabel('What problem does it solve, and who has it?').fill('Blind and low-vision people struggle with map apps.');
  await page.getByLabel('How will you approach it?').fill('Start with audio-first routes for one neighbourhood.');
  await page.click('button:has-text("Continue")');
  await axe(page, 'venture step 3');
  await page.getByRole('radio', { name: /^A prototype/ }).check();
  await page.getByRole('radio', { name: 'With my Pod' }).check();
  await page.click('button:has-text("Continue")');
  await axe(page, 'venture step 4');
  await page.getByRole('checkbox', { name: 'Honest feedback on the idea' }).check();
  await page.click('button:has-text("Continue")');
  await page.getByRole('checkbox', { name: /accurate/ }).check();
  await page.getByRole('checkbox', { name: /I understand the Guild reviews applications/ }).check();
  await page.click('button:has-text("Submit application")');
  await page.waitForFunction(() => document.querySelector('#app-errors')?.textContent?.includes('Not sent'), null, { timeout: 15000 });
  await axe(page, 'venture review: "not sent" error');
  await page.context().close();

  // Dialogs and sheets (design preview of the real components).
  page = await ctx(true);
  await page.goto(server.url + '/design', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Open confirmation' }).click();
  await page.waitForSelector('dialog[open]');
  await axe(page, 'confirmation dialog open');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Open filter sheet' }).click();
  await page.waitForSelector('dialog[open]');
  await axe(page, 'filter sheet open');
  await page.context().close();

  // 2.4.7 and 2.4.11: Tab through key pages; every stop has a visible indicator and is not hidden.
  for (const [p, signedIn] of [['/sign-in', false], ['/home', true], ['/ventures/apply', true], ['/settings/security', true]]) {
    page = await ctx(signedIn);
    await page.goto(server.url + p, { waitUntil: 'networkidle' });
    mustBeAt(page, p);
    const bad = [];
    let stops = 0;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        el.scrollIntoView({ block: 'nearest' });
        const s = getComputedStyle(el);
        const visible = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none');
        const r = el.getBoundingClientRect();
        const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1);
        const cy = Math.min(Math.max(r.top + Math.min(r.height / 2, 10), 0), innerHeight - 1);
        const top = document.elementFromPoint(cx, cy);
        const hidden = !!top && top !== el && !el.contains(top) && !top.contains(el);
        const name = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || el.tagName).trim().slice(0, 30);
        return { visible, hidden, name, tag: el.tagName };
      });
      if (!info) continue;
      stops++;
      if (!info.visible) bad.push(`no visible focus: ${info.tag} "${info.name}"`);
      if (info.hidden) bad.push(`hidden behind something: ${info.tag} "${info.name}"`);
    }
    record(`focus ${p}: ${stops} tab stops visible and not obscured (2.4.7, 2.4.11)`, bad.length === 0, [...new Set(bad)].slice(0, 4).join(' | '));
    await page.context().close();
  }

  // 1.4.12 text spacing: WCAG's override values must not make content overflow (bypassCSP only to inject them).
  for (const [p, signedIn] of [['/sign-in', false], ['/home', true], ['/ventures/apply', true]]) {
    page = await ctx(signedIn, { bypassCSP: true, viewport: VIEWPORTS.mobile });
    await page.goto(server.url + p, { waitUntil: 'networkidle' });
    mustBeAt(page, p);
    await page.addStyleTag({ content: '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }' });
    const over = await page.evaluate(() => {
      const wide = document.documentElement.scrollWidth > innerWidth + 1;
      const clipped = [...document.querySelectorAll('main button, main a, main label, main h1, main h2')]
        .filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX === 'hidden')
        .map((e) => e.textContent.trim().slice(0, 30));
      return { wide, clipped };
    });
    record(`text spacing ${p} @390 (1.4.12)`, !over.wide && over.clipped.length === 0, `${over.wide ? 'page scrolls sideways; ' : ''}${over.clipped.slice(0, 3).join(' | ')}`);
    await page.context().close();
  }
} finally {
  await browser.close();
  server.stop();
}

finish();
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nAccessibility journeys [${ENGINE}]: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures ? 1 : 0;
