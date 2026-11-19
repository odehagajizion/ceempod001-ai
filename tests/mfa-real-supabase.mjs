// MFA browser checks (spec v3 §8.4) against the DISPOSABLE local Supabase stack in CI, through the real app
// (production build) and the real local Auth service. Never a hosted project: refuses any non-127.0.0.1 URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture account: lead.guild (09), used by no other check. Codes come from the setup key shown on the page
// (tests/db/helpers/totp.mjs). Step 4 commits a guild_reviewer assignment for that account through
// supabase/tests/mfa-fixture (CI-only, disposable stack). Every check is recorded with evidence; results go to
// test-results/mfa-real-supabase.json. No secret, code, token or password is logged.
import AxeBuilder from '@axe-core/playwright';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../scripts/db/seed-test-users.mjs';
import { aalOf, totp } from './db/helpers/totp.mjs';

const AUTH = process.env.C1_LOCAL_AUTH_URL ?? '';
const KEY = process.env.C1_LOCAL_AUTH_KEY ?? '';
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(AUTH) || !KEY) {
  console.error(
    'mfa-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.',
  );
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const EMAIL = 'lead.guild@example.test';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
function record(id, title, ok, evidence) {
  results.push({ id, title, status: ok ? 'pass' : 'fail', evidence });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id} ${title}${evidence ? `  ${evidence}` : ''}`);
}
/** The step a check has reached, reported if it fails. */
let stage = '';
/** Where a page is, for failure evidence: path, whether a query is present, first alert and heading. */
async function whereIs(page) {
  if (!page) return '';
  try {
    const u = new URL(page.url());
    const alert =
      (await page
        .locator('[role="alert"]:not(#__next-route-announcer__)')
        .first()
        .textContent({ timeout: 1000 })
        .catch(() => null)) ?? '-';
    const h1 =
      (await page
        .locator('h1')
        .first()
        .textContent({ timeout: 1000 })
        .catch(() => null)) ?? '-';
    return ` | stage: ${stage}; page at ${u.pathname}${u.search ? ' (query present)' : ''}; alert: ${alert.trim().slice(0, 120)}; h1: ${h1.trim().slice(0, 80)}`;
  } catch {
    return ` | stage: ${stage}`;
  }
}
async function check(id, title, fn, page) {
  stage = 'start';
  try {
    const [ok, evidence] = await fn();
    record(id, title, ok, ok ? evidence : evidence + (await whereIs(page)));
  } catch (e) {
    record(
      id,
      title,
      false,
      `step could not complete: ${String(e && e.message).split('\n')[0]}` + (await whereIs(page)),
    );
  }
}

/** The session in a context's cookies (sb-<ref>-auth-token, possibly chunked); never logged. */
async function sessionOf(context) {
  const parts = (await context.cookies())
    .filter((c) => /^sb-[A-Za-z0-9-]+-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => Number(a.name.split('.')[1] ?? -1) - Number(b.name.split('.')[1] ?? -1))
    .map((c) => c.value)
    .join('');
  if (!parts) return null;
  const raw = parts.startsWith('base64-')
    ? Buffer.from(parts.slice(7), 'base64url').toString('utf8')
    : decodeURIComponent(parts);
  return JSON.parse(raw);
}
const aalIn = async (context) => {
  const s = await sessionOf(context);
  return s ? aalOf(s.access_token) : null;
};
const path = (page) => new URL(page.url()).pathname;
async function nextStep() {
  const step = () => Math.floor(Date.now() / 30000);
  const s = step();
  while (step() === s) await sleep(250);
}
async function axeSerious(page) {
  const r = await new AxeBuilder({ page }).analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => v.id);
}
async function signIn(page) {
  await page.goto(SITE + '/sign-in', { waitUntil: 'networkidle' });
  await page.fill('#auth-email', EMAIL);
  await page.fill('#auth-password', LOCAL_ONLY_FIXTURE_PASSWORD);
  await Promise.all([
    page.waitForURL((u) => u.pathname === '/home', { timeout: 20000 }),
    page.click('button[type="submit"]'),
  ]);
}

function startApp() {
  return spawn(
    process.execPath,
    [
      join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'),
      'start',
      '-H',
      '127.0.0.1',
      '-p',
      '3000',
    ],
    {
      cwd: ROOT,
      env: {
        ...process.env,
        NEXT_TELEMETRY_DISABLED: '1',
        SUPABASE_URL: AUTH,
        SUPABASE_PUBLISHABLE_KEY: KEY,
        SITE_URL: SITE,
        AUTH_CLIENT_IP_HEADER: 'x-real-ip',
      },
      stdio: ['ignore', 'ignore', 'ignore'],
    },
  );
}
async function waitForApp() {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(SITE + '/')).ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(500);
  }
  throw new Error('the app did not start');
}

const app = startApp();
let browser;
let secret = '';
try {
  await waitForApp();
  browser = await chromium.launch();

  // M-B1: signed out, both pages lead to sign-in (A-8: nothing changes without a session).
  await check(
    'M-B1',
    'Signed out: /settings/security and /auth/mfa redirect to sign-in',
    async () => {
      const page = await (await browser.newContext()).newPage();
      await page.goto(SITE + '/settings/security', { waitUntil: 'networkidle' });
      const a = path(page);
      await page.goto(SITE + '/auth/mfa?next=%2Fguild', { waitUntil: 'networkidle' });
      const b = path(page);
      return [a === '/sign-in' && b === '/sign-in', `security -> ${a}; step-up -> ${b}`];
    },
  );

  // M-B2: enrol through the page; the session becomes aal2.
  const owner = await browser.newContext();
  const ownerPage = await owner.newPage();
  await check(
    'M-B2',
    'Enrol an authenticator app through /settings/security (session becomes aal2)',
    async () => {
      await signIn(ownerPage);
      await ownerPage.goto(SITE + '/settings/security', { waitUntil: 'networkidle' });
      const axe = await axeSerious(ownerPage);
      await ownerPage.click('button:has-text("Add an authenticator app")');
      await ownerPage.waitForSelector('code[aria-label="Setup key"]', { timeout: 20000 });
      secret = ((await ownerPage.textContent('code[aria-label="Setup key"]')) ?? '').trim();
      const qrAlt = await ownerPage.getAttribute('img[alt^="QR code"]', 'alt');
      await ownerPage.fill('#enrol-code', totp(secret));
      await Promise.all([
        ownerPage.waitForURL((u) => u.searchParams.get('added') === '1', { timeout: 20000 }),
        ownerPage.click('button:has-text("Add app")'),
      ]);
      const added = (await ownerPage.textContent('[role="status"]'))?.includes(
        'Authenticator app added.',
      );
      const aal = await aalIn(owner);
      return [
        axe.length === 0 && !!qrAlt && added && aal === 'aal2',
        `axe serious: ${axe.length}; QR alt text: ${!!qrAlt}; notice: ${added}; aal: ${aal}`,
      ];
    },
    ownerPage,
  );

  // Step 4 fixture: a Guild assignment bound to that factor (disposable stack only).
  const fixture = spawnSync(
    process.execPath,
    [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), 'test', 'db', 'supabase/tests/mfa-fixture'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  record(
    'M-FX',
    'CI fixture: guild_reviewer bound to the enrolled factor',
    fixture.status === 0,
    `exit ${fixture.status}`,
  );

  // M-B3: a Guild role holder at aal1 is sent to step-up; a wrong code is refused; the right one (by keyboard)
  // continues to /guild.
  const fresh = await browser.newContext();
  const page = await fresh.newPage();
  await check(
    'M-B3',
    'aal1 Guild holder: /guild -> /auth/mfa; wrong code refused; right code (keyboard) -> /guild at aal2',
    async () => {
      stage = 'sign in';
      await signIn(page);
      const aal1 = await aalIn(fresh);
      stage = 'open /guild';
      await page.goto(SITE + '/guild', { waitUntil: 'networkidle' });
      const redirected =
        path(page) === '/auth/mfa' && new URL(page.url()).searchParams.get('next') === '/guild';
      const axe = await axeSerious(page);
      stage = 'wrong code';
      await nextStep();
      const good = totp(secret);
      await page.fill('#step-up-code', good === '000000' ? '111111' : '000000');
      await page.click('button:has-text("Continue")');
      // The form's own alert, by its text: the page has other role="alert" regions (Next.js route announcer).
      const refused = await page
        .locator('[role="alert"]', { hasText: 'That code didn’t work' })
        .first()
        .waitFor({ timeout: 20000 })
        .then(
          () => true,
          () => false,
        );
      stage = 'right code by keyboard';
      // A fresh 30-second step: the Auth service may refuse a second verification in the step of a failed one.
      await nextStep();
      await page.fill('#step-up-code', '');
      await page.focus('#step-up-code');
      await page.keyboard.type(totp(secret));
      const posted = page
        .waitForRequest((r) => r.method() === 'POST' && new URL(r.url()).pathname === '/auth/mfa', {
          timeout: 10000,
        })
        .then(
          () => 'yes',
          () => 'no',
        );
      await page.keyboard.press('Enter');
      stage = `right code submitted to the server: ${await posted}`;
      await page.waitForURL((u) => u.pathname === '/guild', { timeout: 20000 });
      const aal2 = await aalIn(fresh);
      return [
        aal1 === 'aal1' &&
          redirected &&
          axe.length === 0 &&
          refused &&
          path(page) === '/guild' &&
          aal2 === 'aal2',
        `start ${aal1}; redirected to step-up: ${redirected}; axe serious: ${axe.length}; wrong code refused: ${refused}; landed ${path(page)} at ${aal2}`,
      ];
    },
    page,
  );

  // M-B4: remove the factor (confirmation dialog); Guild routes then offer no way through.
  await check(
    'M-B4',
    'Remove the factor with confirmation; /guild then shows the no-factor step-up page',
    async () => {
      stage = 'open security page';
      await page.goto(SITE + '/settings/security', { waitUntil: 'networkidle' });
      stage = 'open remove dialog';
      await page.click('button:has-text("Remove")');
      await page.waitForSelector('dialog[open]', { timeout: 10000 });
      const dialogText = (await page.textContent('dialog[open]')) ?? '';
      const warnsGuild = dialogText.includes('Your Guild access stops immediately');
      await Promise.all([
        page.waitForURL((u) => u.searchParams.get('removed') === '1', { timeout: 20000 }),
        page.click('dialog[open] button:has-text("Remove app")'),
      ]);
      const aal = await aalIn(fresh);
      await page.goto(SITE + '/guild', { waitUntil: 'networkidle' });
      const heading = (await page.textContent('h1')) ?? '';
      secret = '';
      return [
        warnsGuild &&
          aal === 'aal1' &&
          path(page) === '/auth/mfa' &&
          heading.includes('needs your authenticator app'),
        `dialog warns about Guild access: ${warnsGuild}; aal after removal: ${aal}; /guild -> ${path(page)} (${heading.trim()})`,
      ];
    },
    page,
  );
} finally {
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(
  join(ROOT, 'test-results', 'mfa-real-supabase.json'),
  JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2),
);
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nMFA real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures ? 1 : 0;
