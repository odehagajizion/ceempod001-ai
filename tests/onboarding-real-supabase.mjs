// C2 onboarding browser checks (C2 spec v1 §5) against the DISPOSABLE local Supabase stack in CI, through the
// real app (production build) and the real local API and Auth service. Never a hosted project: refuses any
// non-127.0.0.1 URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture accounts: eze.safety (07) and nwosu.guild (06), used by no other check; eze is left completed in this
// disposable stack. The browser runs in Pacific/Auckland, so the zone the app detects and shows is not WAT.
// Results go to test-results/onboarding-real-supabase.json. No password or token is logged.
import AxeBuilder from '@axe-core/playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../scripts/db/seed-test-users.mjs';
import { tickDeclarations } from './lib.mjs';

const AUTH = process.env.C1_LOCAL_AUTH_URL ?? '';
const KEY = process.env.C1_LOCAL_AUTH_KEY ?? '';
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(AUTH) || !KEY) {
  console.error(
    'onboarding-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.',
  );
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const EZE = 'eze.safety@example.test';
const NWOSU = 'nwosu.guild@example.test';
const ZONE = 'Pacific/Auckland';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
let stage = '';
function record(id, title, ok, evidence) {
  results.push({ id, title, status: ok ? 'pass' : 'fail', evidence });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id} ${title}${evidence ? `  ${evidence}` : ''}`);
}
async function whereIs(page) {
  if (!page) return ` | stage: ${stage}`;
  try {
    const h1 =
      (await page
        .locator('h1')
        .first()
        .textContent({ timeout: 1000 })
        .catch(() => null)) ?? '-';
    return ` | stage: ${stage}; page at ${new URL(page.url()).pathname}; h1: ${h1.trim().slice(0, 80)}`;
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

const path = (page) => new URL(page.url()).pathname;
const h1 = async (page) => ((await page.textContent('h1')) ?? '').trim();
async function axeSerious(page) {
  const r = await new AxeBuilder({ page }).analyze();
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => v.id);
}
/** True once the error summary has focus: it moves just after the summary appears, so this waits (up to 5 s). */
const errorsFocused = (page) =>
  page
    .waitForFunction(() => document.activeElement?.id === 'onboarding-errors', null, { timeout: 5000 })
    .then(
      () => true,
      () => false,
    );
async function signIn(page, email) {
  await page.goto(SITE + '/sign-in', { waitUntil: 'networkidle' });
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', LOCAL_ONLY_FIXTURE_PASSWORD);
  await Promise.all([
    page.waitForURL((u) => u.pathname === '/home', { timeout: 20000 }),
    page.click('button[type="submit"]'),
  ]);
}
/** Clicks "Save and continue" and waits for the next step's heading. */
async function saveAndWait(page, nextTitle) {
  await page.click('button:has-text("Save and continue")');
  await page.waitForFunction(
    (t) => document.querySelector('h1')?.textContent?.trim() === t,
    nextTitle,
    { timeout: 20000 },
  );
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
try {
  await waitForApp();
  browser = await chromium.launch();
  const newContext = () => browser.newContext({ timezoneId: ZONE });

  // OB-1: steps 1 and 2 save to the account; a missing name is caught with a focused summary.
  const first = await (await newContext()).newPage();
  await check(
    'OB-1',
    'Steps 1-2: errors summarised and focused; Save and continue saves and moves on',
    async () => {
      stage = 'sign in';
      await signIn(first, EZE);
      await first.goto(SITE + '/onboarding', { waitUntil: 'networkidle' });
      const start = await h1(first);
      const axe = await axeSerious(first);
      stage = 'empty name';
      await first.click('button:has-text("Save and continue")');
      await first.waitForSelector('#onboarding-errors', { timeout: 5000 });
      const focused = await errorsFocused(first);
      stage = 'step 1';
      await first.getByLabel('Display name').fill('Eze');
      await first.getByLabel('Country (optional)').selectOption('GH');
      await first.getByRole('checkbox', { name: 'Join a Pod' }).check();
      await saveAndWait(first, 'How much experience do you have?');
      stage = 'step 2';
      await first.getByRole('radio', { name: 'Some basics' }).check();
      await saveAndWait(first, 'Skills and interests');
      return [
        start === 'Tell us the basics' && axe.length === 0 && focused,
        `start "${start}"; axe serious: ${axe.length}; error summary focused: ${focused}; reached step 3`,
      ];
    },
    first,
  );

  // OB-2: resume on another device (a new browser context and session).
  const second = await (await newContext()).newPage();
  await check(
    'OB-2',
    'Resume: a new session opens at step 3 with earlier answers kept',
    async () => {
      stage = 'sign in again';
      await signIn(second, EZE);
      await second.goto(SITE + '/onboarding', { waitUntil: 'networkidle' });
      const at = await h1(second);
      stage = 'back to step 1';
      await second.click('button:has-text("Back")');
      await second.click('button:has-text("Back")');
      const name = await second.getByLabel('Display name').inputValue();
      const country = await second.getByLabel('Country (optional)').inputValue();
      const pod = await second.getByRole('checkbox', { name: 'Join a Pod' }).isChecked();
      return [
        at === 'Skills and interests' && name === 'Eze' && country === 'GH' && pod,
        `resumed at "${at}"; name kept: ${name === 'Eze'}; country: ${country}; intent kept: ${pod}`,
      ];
    },
    second,
  );

  // OB-3: skip the optional steps; Finish needs the tick; completion shows the time in the member's zone.
  await check(
    'OB-3',
    'C2.1 skills per skill (bad link refused, then saved); skip; Finish refused without the tick, then completes',
    async () => {
      stage = 'to step 3';
      await saveAndWait(second, 'How much experience do you have?');
      await saveAndWait(second, 'Skills and interests');
      stage = 'skills: design, demonstrated, bad link';
      const design = second.locator('li[data-skill="design"]');
      await design.getByRole('checkbox', { name: 'I can contribute this' }).check();
      await design.getByRole('radio', { name: /^Demonstrated/ }).check();
      await design.getByLabel('Design link 1 (optional)').fill('http://insecure.example');
      await second.locator('li[data-skill="product"]').getByRole('checkbox', { name: 'I want to learn this' }).check();
      const skillsAxe = await axeSerious(second);
      await second.click('button:has-text("Save and continue")');
      await second.waitForSelector('#onboarding-errors', { timeout: 5000 });
      const linkRefused = ((await second.textContent('#onboarding-errors')) ?? '').includes(
        'Design: Links must be full https:// addresses.',
      );
      const summaryFocused = await errorsFocused(second);
      stage = 'skills: fixed link, saved';
      await design.getByLabel('Design link 1 (optional)').fill('https://example.com/portfolio');
      await saveAndWait(second, 'When can you take part?');
      stage = 'skip';
      await second.click('button:has-text("Skip optional steps")');
      const atConduct = await h1(second);
      const axe = await axeSerious(second);
      stage = 'finish without tick';
      await second.click('button:has-text("Finish")');
      await second.waitForSelector('#onboarding-errors', { timeout: 5000 });
      const refused = ((await second.textContent('#onboarding-errors')) ?? '').includes(
        'Please tick the box to continue.',
      );
      stage = 'finish';
      await second.getByRole('checkbox', { name: /I have read the conduct code/ }).check();
      await tickDeclarations(second); // L2: shown when the TEST policy fixture is published (local stack only)
      await second.click('button:has-text("Finish")');
      await second.waitForFunction(
        () => document.querySelector('h1')?.textContent?.startsWith('You are in'),
        null,
        { timeout: 20000 },
      );
      const heading = await h1(second);
      const finished = ((await second.textContent('[data-completed-at]')) ?? '').trim();
      const inZone = /GMT\+1[23]|NZ[DS]T/.test(finished);
      return [
        skillsAxe.length === 0 &&
          linkRefused &&
          summaryFocused &&
          atConduct === 'Before you join' &&
          axe.length === 0 &&
          refused &&
          heading === 'You are in, Eze' &&
          inZone,
        `skills axe serious: ${skillsAxe.length}; bad link refused: ${linkRefused}, summary focused: ${summaryFocused}; conduct step: ${atConduct === 'Before you join'}; axe serious: ${axe.length}; refused without tick: ${refused}; "${heading}"; ${finished}`,
      ];
    },
    second,
  );

  // OB-4: finished members are sent Home, and Home no longer asks to finish setting up.
  await check(
    'OB-4',
    '/onboarding after completion goes to Home; no setup prompt there',
    async () => {
      await second.goto(SITE + '/onboarding', { waitUntil: 'networkidle' });
      const landed = path(second);
      const prompt = (await second.textContent('main')) ?? '';
      return [
        landed === '/home' && !prompt.includes('Finish setting up'),
        `landed ${landed}; setup prompt shown: ${prompt.includes('Finish setting up')}`,
      ];
    },
    second,
  );

  // OB-6 (C2.1): the skills saved during setup are on the profile, always as self-assessed; the member edits them and
  // every change is in their history.
  await check(
    'OB-6',
    'Profile: self-assessed skills shown, edited, and every change kept in the history',
    async () => {
      stage = 'profile';
      await second.goto(SITE + '/profile', { waitUntil: 'networkidle' });
      const panel = second.locator('[data-skills-panel]');
      const summary = ((await panel.locator('[data-skills-summary]').textContent()) ?? '').trim();
      const historyBefore = ((await panel.locator('[data-skill-history] summary').textContent()) ?? '').trim();
      stage = 'edit skills';
      await panel.getByRole('button', { name: 'Edit skills' }).click();
      await panel.locator('li[data-skill="product"]').getByRole('checkbox', { name: 'I want to learn this' }).uncheck();
      const business = panel.locator('li[data-skill="business"]');
      await business.getByRole('checkbox', { name: 'I want to learn this' }).check();
      await business.getByRole('radio', { name: /^Exploring/ }).check();
      const editAxe = await axeSerious(second);
      await panel.getByRole('button', { name: 'Save skills' }).click();
      await second.waitForSelector('[data-skills-saved]', { timeout: 20000 });
      await second.reload({ waitUntil: 'networkidle' });
      const after = ((await panel.locator('[data-skills-summary]').textContent()) ?? '').trim();
      const historyAfter = ((await panel.locator('[data-skill-history] summary').textContent()) ?? '').trim();
      await panel.locator('[data-skill-history] summary').click();
      const entries = ((await panel.locator('[data-skill-history]').textContent()) ?? '');
      const ok =
        summary === 'Can contribute: Design (self-assessed: Demonstrated). Wants to learn: Product management' &&
        historyBefore === 'Change history (2)' &&
        editAxe.length === 0 &&
        after === 'Can contribute: Design (self-assessed: Demonstrated). Wants to learn: Business and entrepreneurship' &&
        historyAfter === 'Change history (4)' &&
        entries.includes('Product management removed') &&
        entries.includes('Business and entrepreneurship added: wants to learn, self-assessed Exploring') &&
        entries.includes('during setup') &&
        !/verified/i.test(summary + after);
      return [ok, `before "${summary}" (${historyBefore}); edit axe serious: ${editAxe.length}; after "${after}" (${historyAfter})`];
    },
    second,
  );

  // OB-5: a member who has not finished sees a soft prompt on Home, and can do step 1 by keyboard alone.
  const kb = await (await newContext()).newPage();
  await check(
    'OB-5',
    'Unfinished member: Home prompt; step 1 by keyboard only',
    async () => {
      stage = 'sign in';
      await signIn(kb, NWOSU);
      const prompt = ((await kb.textContent('main')) ?? '').includes('Finish setting up');
      await kb.goto(SITE + '/onboarding', { waitUntil: 'networkidle' });
      stage = 'tab to the name field';
      let reached = false;
      for (let i = 0; i < 25 && !reached; i++) {
        await kb.keyboard.press('Tab');
        reached = await kb.evaluate(
          () => document.activeElement?.getAttribute('name') === 'displayName',
        );
      }
      stage = 'type and submit';
      await kb.keyboard.type('Nwosu');
      await kb.keyboard.press('Enter');
      await kb.waitForFunction(
        () =>
          document.querySelector('h1')?.textContent?.trim() === 'How much experience do you have?',
        null,
        { timeout: 20000 },
      );
      return [
        prompt && reached,
        `Home prompt: ${prompt}; name field reached by Tab: ${reached}; Enter saved step 1`,
      ];
    },
    kb,
  );
} finally {
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(
  join(ROOT, 'test-results', 'onboarding-real-supabase.json'),
  JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2),
);
const failures = results.filter((r) => r.status === 'fail').length;
console.log(
  `\nOnboarding real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`,
);
process.exitCode = failures ? 1 : 0;
