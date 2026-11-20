// E2b Pod workspace browser checks (E2b spec v1 §4) against the DISPOSABLE local Supabase stack in CI, through the
// real app (production build) and the real local API and Auth service. Never a hosted project: refuses any
// non-127.0.0.1 URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture accounts: kojo.member (04) founds a Pod; halima.reviewer (05) joins it; outsider (10) is not a member.
// The Pod is set up through the API (E2a functions), used through the browser, and closed at the end. Results go to
// test-results/workspace-real-supabase.json. No password or token is logged.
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
  console.error('workspace-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const FOUNDER = 'kojo.member@example.test';
const MEMBER = 'halima.reviewer@example.test';
const OUTSIDER = 'outsider@example.test';
const TASK = 'Map the bus stops';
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
    return ` | stage: ${stage}; page at ${new URL(page.url()).pathname}${new URL(page.url()).search}; h1: ${h1.trim().slice(0, 80)}`;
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
const mainText = async (page) => ((await page.textContent('main')) ?? '').replace(/\s+/g, ' ');
const waitFor = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 20000 });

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

/** A real API session for a fixture (public key); onboarding is finished first through the C2 functions if needed. */
async function apiAs(email, name) {
  const c = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('fixture sign-in failed');
  const m = await c.from('members').select('onboarding_completed_at').single();
  if (!m.data?.onboarding_completed_at) {
    const a = await c.rpc('save_onboarding_step', { p_step: 1, p_answers: { display_name: name } });
    const b = await c.rpc('complete_onboarding', { p_conduct_version: 'draft-1', p_time_zone: 'Africa/Lagos' });
    if (a.error || b.error) throw new Error('fixture onboarding failed');
  }
  return c;
}
async function signIn(page, email) {
  await page.goto(SITE + '/sign-in', { waitUntil: 'networkidle' });
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', LOCAL_ONLY_FIXTURE_PASSWORD);
  await Promise.all([page.waitForURL((u) => u.pathname === '/home', { timeout: 20000 }), page.click('button[type="submit"]')]);
}

const app = startApp();
let browser;
let founderApi;
let memberApi;
let pod = '';
try {
  // Set-up through the E2a functions: the Founder's Pod with the member in it.
  founderApi = await apiAs(FOUNDER, 'Kojo');
  memberApi = await apiAs(MEMBER, 'Halima');
  await (await apiAs(OUTSIDER, 'Out Sider')).auth.signOut({ scope: 'local' });
  const created = await founderApi.rpc('create_pod', {
    p_name: 'Transit maps', p_purpose: 'Map the city buses for people who use screen readers.', p_focus_skills: ['research'],
    p_seats: 3, p_weekly_time: 'lt3', p_rhythm: 'weekly', p_label: 'builder',
  });
  if (created.error) throw new Error(`set-up: create_pod ${created.error.code}`);
  pod = created.data;
  const req = await memberApi.rpc('request_to_join', { p_pod: pod, p_note: null, p_label: 'learner' });
  if (req.error) throw new Error(`set-up: request_to_join ${req.error.code}`);
  const ok = await founderApi.rpc('decide_request', { p_request: req.data, p_accept: true, p_reason: null });
  if (ok.error) throw new Error(`set-up: decide_request ${ok.error.code}`);

  await waitForApp();
  browser = await chromium.launch();
  const founder = await (await browser.newContext()).newPage();
  const member = await (await browser.newContext()).newPage();
  const outsider = await (await browser.newContext()).newPage();

  // WS-1: the Founder writes the overview; members read it.
  await check('WS-1', 'Founder writes the overview; a member reads it', async () => {
    stage = 'sign in as Founder';
    await signIn(founder, FOUNDER);
    await founder.goto(`${SITE}/pods/${pod}`, { waitUntil: 'networkidle' });
    const tabs = await founder.locator('[data-workspace-tabs] a').allTextContents();
    await founder.getByRole('button', { name: 'Write the overview' }).click();
    await founder.getByLabel('The problem').fill('Bus maps do not work with screen readers.');
    await founder.getByRole('button', { name: 'Save overview' }).click();
    await waitFor(founder, () => document.querySelector('[data-overview]')?.textContent?.includes('Bus maps do not work'));
    stage = 'sign in as member';
    await signIn(member, MEMBER);
    await member.goto(`${SITE}/pods/${pod}`, { waitUntil: 'networkidle' });
    const reads = (await mainText(member)).includes('Bus maps do not work with screen readers.');
    const noEdit = !(await member.getByRole('button', { name: /overview/ }).count());
    return [JSON.stringify(tabs) === '["Overview","Tasks","Check-ins"]' && reads && noEdit,
      `tabs: ${JSON.stringify(tabs)}; member reads it: ${reads}; member has no edit button: ${noEdit}`];
  }, founder);

  // WS-2: a member adds a task and moves it to Done by keyboard only (no drag, W-3).
  await check('WS-2', 'Member adds a task and moves it To do → Done by keyboard only', async () => {
    await member.goto(`${SITE}/pods/${pod}?tab=tasks`, { waitUntil: 'networkidle' });
    await member.getByRole('button', { name: 'Add task' }).focus();
    await member.keyboard.press('Enter');
    await member.getByRole('textbox', { name: /^Task / }).focus();
    await member.keyboard.type(TASK);
    await member.locator('form[aria-label="Add a task"] button[type="submit"]').focus();
    await member.keyboard.press('Enter');
    await waitFor(member, (t) => document.querySelector('[data-column="todo"]')?.textContent?.includes(t), TASK);
    stage = 'move by keyboard';
    const card = member.locator('[data-column="todo"] li', { hasText: TASK });
    await card.getByLabel('Move to', { exact: true }).focus();
    await member.keyboard.press('End'); // the last choice: Done
    await card.getByRole('button', { name: 'Move' }).focus();
    await member.keyboard.press('Enter');
    await waitFor(member, (t) => document.querySelector('[data-column="done"]')?.textContent?.includes(t), TASK);
    const draggable = await member.locator('[draggable="true"]').count();
    return [draggable === 0, `in Done by keyboard; draggable elements: ${draggable}`];
  }, member);

  // WS-3: "Assign to me", then the Mine filter shows it for the member and not for the Founder.
  await check('WS-3', 'Assign to me; Mine shows only my tasks', async () => {
    await member.locator('[data-column="done"] li', { hasText: TASK }).getByRole('button', { name: 'Assign to me' }).click();
    await waitFor(member, (t) => [...document.querySelectorAll('[data-column="done"] li')].some((l) => l.textContent.includes(t) && l.textContent.includes('Assigned to you')), TASK);
    await member.goto(`${SITE}/pods/${pod}?tab=tasks&mine=1`, { waitUntil: 'networkidle' });
    const mine = (await member.locator('[data-column="done"]').textContent())?.includes(TASK);
    await founder.goto(`${SITE}/pods/${pod}?tab=tasks&mine=1`, { waitUntil: 'networkidle' });
    const notFounders = !(await mainText(founder)).includes(TASK);
    return [!!mine && notFounders, `member's Mine shows it: ${mine}; Founder's Mine does not: ${notFounders}`];
  }, member);

  // WS-4: a check-in is posted, then edited in the same week; the Founder sees the edit.
  await check('WS-4', 'Post a check-in, edit it the same week; the Founder sees it', async () => {
    await member.goto(`${SITE}/pods/${pod}?tab=check-ins`, { waitUntil: 'networkidle' });
    await member.getByRole('textbox', { name: /^Moved / }).fill('Mapped ten stops');
    await member.getByRole('button', { name: 'Post check-in' }).click();
    await waitFor(member, () => document.querySelector('[data-check-ins]')?.textContent?.includes('Mapped ten stops'));
    await member.getByRole('textbox', { name: /^Blocked / }).fill('Need the bus timetable');
    await member.getByRole('button', { name: 'Update check-in' }).click();
    await waitFor(member, () => document.querySelector('[data-check-ins]')?.textContent?.includes('Need the bus timetable'));
    const kept = (await member.getByRole('textbox', { name: /^Moved / }).inputValue()) === 'Mapped ten stops';
    await founder.goto(`${SITE}/pods/${pod}?tab=check-ins`, { waitUntil: 'networkidle' });
    const seen = await founder.locator('[data-check-ins] li').allTextContents();
    const one = seen.length === 1 && seen[0].includes('Need the bus timetable');
    return [kept && one, `answers kept after saving: ${kept}; Founder sees one check-in with the edit: ${one}`];
  }, member);

  // WS-5: anyone outside the Pod gets 404 on every tab.
  await check('WS-5', 'A non-member gets 404 on every workspace tab', async () => {
    stage = 'sign in as outsider';
    await signIn(outsider, OUTSIDER);
    const codes = [];
    for (const tab of ['overview', 'tasks', 'check-ins']) {
      const r = await outsider.goto(`${SITE}/pods/${pod}?tab=${tab}`, { waitUntil: 'networkidle' });
      codes.push(r?.status());
    }
    const leaks = (await mainText(outsider)).includes(TASK);
    return [codes.every((c) => c === 404) && !leaks, `HTTP ${codes.join(', ')}; task visible: ${leaks}`];
  }, outsider);

  // WS-6: phone width and axe on the tasks and check-ins tabs.
  await check('WS-6', 'Phone width: no horizontal overflow; axe on Tasks and Check-ins', async () => {
    await member.setViewportSize({ width: 390, height: 844 });
    const out = [];
    for (const tab of ['tasks', 'check-ins']) {
      await member.goto(`${SITE}/pods/${pod}?tab=${tab}`, { waitUntil: 'networkidle' });
      const sw = await member.evaluate(() => document.documentElement.scrollWidth);
      out.push(`${tab}: scrollWidth ${sw}, axe ${JSON.stringify(await axeSerious(member))}`);
    }
    return [out.every((o) => /scrollWidth (\d+)/.exec(o)[1] <= 390 && o.endsWith('axe []')), out.join('; ')];
  }, member);
} finally {
  // Leave the stack as found: the member leaves and the Founder closes the Pod.
  if (pod) {
    await memberApi?.rpc('leave_pod', { p_pod: pod });
    await founderApi?.rpc('close_pod', { p_pod: pod });
  }
  await memberApi?.auth.signOut({ scope: 'local' });
  await founderApi?.auth.signOut({ scope: 'local' });
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'workspace-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nWorkspace real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures || results.length === 0 ? 1 : 0;
