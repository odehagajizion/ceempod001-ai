// D1 Learn browser checks (D1 spec v1 §4) against the DISPOSABLE local Supabase stack in CI,
// through the real app (production build) and the real local API and Auth service. Never a hosted project:
// refuses any non-127.0.0.1 URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture account: eze.safety (07). Its onboarding is finished first through the C2 functions if needed. It is
// left with no active goal. Results go to test-results/learn-real-supabase.json. No password or token is logged.
import AxeBuilder from '@axe-core/playwright';
import { createClient } from '@supabase/supabase-js';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../scripts/db/seed-test-users.mjs';

const AUTH = process.env.C1_LOCAL_AUTH_URL ?? '';
const KEY = process.env.C1_LOCAL_AUTH_KEY ?? '';
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(AUTH) || !KEY) {
  console.error('learn-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const EMAIL = 'eze.safety@example.test';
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
    const h1 = (await page.locator('h1').first().textContent({ timeout: 1000 }).catch(() => null)) ?? '-';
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
    record(id, title, false, `step could not complete: ${String(e && e.message).split('\n')[0]}` + (await whereIs(page)));
  }
}
async function axeSerious(page) {
  const r = await new AxeBuilder({ page }).analyze();
  return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id);
}
const savedText = async (page) =>
  ((await page.locator('[data-saved]').first().textContent({ timeout: 10000 }).catch(() => '')) ?? '').trim();
const chipOf = async (page, row) =>
  ((await page.locator(`li[data-row="${row}"] [class*="chip"]`).first().textContent()) ?? '').trim();
/** Waits for the row's chip to show the audience (the page re-renders after the server saves). */
async function waitChip(page, row, label) {
  await page.waitForFunction(
    ([r, l]) => document.querySelector(`li[data-row="${r}"] [class*="chip"]`)?.textContent?.trim() === l,
    [row, label],
    { timeout: 20000 },
  );
}
const selectFor = (page, label) => page.getByLabel(`Who can see your ${label.toLowerCase()}?`);

function startApp() {
  return spawn(process.execPath, [join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', '3000'], {
    cwd: ROOT,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', SUPABASE_URL: AUTH, SUPABASE_PUBLISHABLE_KEY: KEY, SITE_URL: SITE, AUTH_CLIENT_IP_HEADER: 'x-real-ip' },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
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

/** Finishes the fixture's onboarding through the C2 functions when needed (real session, public key). */
async function ensureOnboarded() {
  const c = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email: EMAIL, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('fixture sign-in failed');
  const m = await c.from('members').select('onboarding_completed_at').single();
  if (!m.data?.onboarding_completed_at) {
    const a = await c.rpc('save_onboarding_step', { p_step: 1, p_answers: { display_name: 'Eze' } });
    const b = await c.rpc('complete_onboarding', { p_conduct_version: 'draft-1', p_time_zone: 'Africa/Lagos' });
    if (a.error || b.error) throw new Error('fixture onboarding failed');
  }
  await c.auth.signOut({ scope: 'local' }); // this client only: the browser session stays signed in
}

const result = async (page) =>
  ((await page.locator('[data-learn-result]').first().textContent({ timeout: 15000 }).catch(() => '')) ?? '').trim();
/** Waits until the page text includes `text` (the page re-renders after the server saves). */
const waitText = (page, text) =>
  page.waitForFunction((t) => document.querySelector('main')?.textContent?.includes(t), text, { timeout: 20000 });

const app = startApp();
let browser;
try {
  await ensureOnboarded();
  await waitForApp();
  browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  await page.goto(SITE + '/sign-in', { waitUntil: 'networkidle' });
  await page.fill('#auth-email', EMAIL);
  await page.fill('#auth-password', LOCAL_ONLY_FIXTURE_PASSWORD);
  await Promise.all([page.waitForURL((u) => u.pathname === '/home', { timeout: 20000 }), page.click('button[type="submit"]')]);

  // LN-1: add a goal; afterwards no second goal is offered (R-12).
  await check('LN-1', 'Add a goal (errors first); then no second goal is offered', async () => {
    await page.goto(SITE + '/learn', { waitUntil: 'networkidle' });
    const axe = await axeSerious(page);
    await page.click('form[aria-label="Add a learning goal"] button[type="submit"]');
    const refused = (await result(page)).includes('Check them');
    await page.getByLabel('What do you want to learn?').fill('Run a user interview on my own');
    await page.getByLabel('Which skill is it about?').selectOption('research');
    await page.click('form[aria-label="Add a learning goal"] button[type="submit"]');
    await page.waitForSelector('[data-goal-active]', { timeout: 20000 });
    const heading = ((await page.textContent('#goal-active')) ?? '').trim();
    const noSecond = !(await page.$('form[aria-label="Add a learning goal"]'));
    return [axe.length === 0 && refused && heading === 'Your goal: Run a user interview on my own' && noSecond,
      `axe serious: ${axe.length}; empty form refused: ${refused}; "${heading}"; add-goal form gone: ${noSecond}`];
  }, page);

  // LN-2: save a draft; submitting needs links and the write-up; then "Completed, review pending".
  await check('LN-2', 'Draft saved; submit refused until complete; then "Completed, review pending"', async () => {
    await page.click('button:has-text("Add evidence")');
    await page.getByLabel('Title').fill('Interview guide');
    await page.click('form[aria-label="Add evidence"] button:has-text("Save as draft")');
    await waitText(page, 'Draft, not sent');
    await page.click('[data-evidence="draft"] button:has-text("Edit")');
    await page.click('form[aria-label="Edit Interview guide"] button:has-text("Submit for review")');
    // Wait for the server's answer before reading it.
    const refused = await page
      .waitForFunction(
        () => document.querySelector('form[aria-label="Edit Interview guide"]')?.textContent?.includes('Add at least one link'),
        null,
        { timeout: 15000 },
      )
      .then(() => true, () => false);
    await page.getByLabel('Link 1').fill('https://example.com/interview-guide');
    await page.getByLabel('What you did and what you learned').fill('I wrote an interview guide and tried it with a friend.');
    await page.click('form[aria-label="Edit Interview guide"] button:has-text("Submit for review")');
    await waitText(page, 'Completed, review pending');
    const state = ((await page.textContent('[data-evidence="completed"]')) ?? '').includes('Completed, review pending');
    const axe = await axeSerious(page);
    return [refused && state && axe.length === 0, `submit without links refused: ${refused}; completed: ${state}; axe serious: ${axe.length}`];
  }, page);

  // LN-3: completed evidence can be edited and withdrawn; a draft can be deleted after confirming.
  await check('LN-3', 'Edit completed evidence; withdraw it; delete the draft after confirming', async () => {
    await page.click('[data-evidence="completed"] button:has-text("Edit")');
    await page.getByLabel('Title').fill('Interview guide v2');
    await page.click('form[aria-label="Edit Interview guide"] button:has-text("Save changes")');
    await waitText(page, 'Interview guide v2');
    await page.click('[data-evidence="completed"] button:has-text("Withdraw")');
    await page.waitForSelector('[data-evidence="draft"]', { timeout: 20000 });
    await page.click('[data-evidence="draft"] button:has-text("Delete draft")');
    await page.waitForSelector('dialog[open]', { timeout: 5000 });
    const warns = ((await page.textContent('dialog[open]')) ?? '').includes('cannot be undone');
    await page.click('dialog[open] button:has-text("Delete draft")');
    await page.waitForFunction(() => !document.querySelector('[data-evidence]'), null, { timeout: 20000 });
    return [warns, `dialog warns: ${warns}; evidence gone after delete`];
  }, page);

  // LN-4: finishing the goal moves it to Past goals and offers a new one.
  await check('LN-4', 'Finish the goal: it appears in Past goals and a new goal can be added', async () => {
    await page.click('button:has-text("I finished this goal")');
    await page.waitForSelector('form[aria-label="Add a learning goal"]', { timeout: 20000 });
    const past = ((await page.textContent('section[aria-labelledby="past-goals"]')) ?? '').includes('Finished');
    return [past, `past goals shows Finished: ${past}`];
  }, page);
} finally {
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'learn-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nLearn real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures || results.length === 0 ? 1 : 0;
