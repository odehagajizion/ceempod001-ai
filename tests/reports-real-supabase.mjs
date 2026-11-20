// Fb report browser checks (F spec v1 §4; F4) against the DISPOSABLE local Supabase stack in CI, through the real
// app (production build) and the real local API and Auth service. Never a hosted project: refuses any non-127.0.0.1
// URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture accounts: kojo.member (04) founds a Pod and sends a message; halima.reviewer (05) joins and reports it;
// eze.safety (07) enrols an authenticator app through the real Auth service and, through the CI-only fixture
// supabase/tests/report-fixture, holds guild_safety_reviewer bound to it and is assigned the report (assignment by a
// Guild lead is covered by supabase/tests/database/135). The Pod is closed at the end. Results go to
// test-results/reports-real-supabase.json. No secret, code, token or password is logged.
import AxeBuilder from '@axe-core/playwright';
import { createClient } from '@supabase/supabase-js';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../scripts/db/seed-test-users.mjs';
import { totp } from './db/helpers/totp.mjs';

const AUTH = process.env.C1_LOCAL_AUTH_URL ?? '';
const KEY = process.env.C1_LOCAL_AUTH_KEY ?? '';
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(AUTH) || !KEY) {
  console.error('reports-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const SENDER = 'kojo.member@example.test';
const REPORTER = 'halima.reviewer@example.test';
const REVIEWER = 'eze.safety@example.test';
const POD = 'Report practice';
const REPORTED = 'You are useless and should leave';
const OTHER = 'Here is the plan for this week';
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
const mainText = async (page) => ((await page.textContent('main')) ?? '').replace(/\s+/g, ' ');
const waitFor = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 20000 });
async function nextStep() {
  const step = () => Math.floor(Date.now() / 30000);
  const s = step();
  while (step() === s) await sleep(250);
}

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
let senderApi;
let reporterApi;
let pod = '';
let convPath = '';
let secret = '';
try {
  // Set-up through the API: kojo's Pod with halima; one message each way in the Pod conversation.
  senderApi = await apiAs(SENDER, 'Kojo');
  reporterApi = await apiAs(REPORTER, 'Halima');
  const created = await senderApi.rpc('create_pod', {
    p_name: POD, p_purpose: 'Practise giving clear, kind feedback to each other.', p_focus_skills: ['writing'],
    p_seats: 3, p_weekly_time: 'lt3', p_rhythm: 'async', p_label: 'builder',
  });
  if (created.error) throw new Error(`set-up: create_pod ${created.error.code}`);
  pod = created.data;
  const req = await reporterApi.rpc('request_to_join', { p_pod: pod, p_note: null, p_label: 'learner' });
  const dec = await senderApi.rpc('decide_request', { p_request: req.data, p_accept: true, p_reason: null });
  if (req.error || dec.error) throw new Error('set-up: joining failed');
  const inbox = await senderApi.rpc('get_inbox');
  const conv = (inbox.data ?? []).find((c) => c.kind === 'pod' && c.title === POD);
  if (!conv) throw new Error('set-up: no Pod conversation');
  convPath = `/inbox/${conv.conversation_id}`;
  const s1 = await reporterApi.rpc('send_message', { p_conversation: conv.conversation_id, p_body: OTHER });
  const s2 = await senderApi.rpc('send_message', { p_conversation: conv.conversation_id, p_body: REPORTED });
  if (s1.error || s2.error) throw new Error('set-up: messages failed');

  // The safety reviewer enrols an authenticator app through the real Auth service (secret kept in memory only).
  const reviewerApi = await apiAs(REVIEWER, 'Eze');
  const enrol = await reviewerApi.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'reports check' });
  if (enrol.error) throw new Error('set-up: enrolment failed');
  secret = enrol.data.totp.secret;
  const ver = await reviewerApi.auth.mfa.challengeAndVerify({ factorId: enrol.data.id, code: totp(secret) });
  if (ver.error) throw new Error('set-up: factor verification failed');
  await reviewerApi.auth.signOut({ scope: 'local' });

  await waitForApp();
  browser = await chromium.launch();
  const reporter = await (await browser.newContext()).newPage();
  const reviewer = await (await browser.newContext()).newPage();
  const sender = await (await browser.newContext()).newPage();

  // RP-1: the member reports one message; the form says what the Guild sees and that it cannot be taken back.
  await check('RP-1', 'Report a message: one category, a note, the stated scope; then "You reported this message"', async () => {
    stage = 'sign in as reporter';
    await signIn(reporter, REPORTER);
    await reporter.goto(SITE + convPath, { waitUntil: 'networkidle' });
    const ownHasNoReport = !(await reporter.locator('[data-message="mine"]').getByRole('button', { name: /^Report/ }).count());
    await reporter.locator('[data-message="theirs"]').getByRole('button', { name: /^Report this message/ }).click();
    const form = reporter.locator('[data-report-form]');
    const scope = ((await form.textContent()) ?? '').includes('Nothing before or after it');
    await form.getByRole('radio', { name: 'Harassment or bullying' }).check();
    await form.getByRole('textbox', { name: /^Anything else/ }).fill('This keeps happening.');
    await form.getByRole('button', { name: 'Send report' }).click();
    await waitFor(reporter, () => document.querySelector('main')?.textContent?.includes('You reported this message'));
    const axe = await axeSerious(reporter);
    return [ownHasNoReport && scope && axe.length === 0, `no Report on own message: ${ownHasNoReport}; scope stated: ${scope}; axe serious: ${axe.length}`];
  }, reporter);

  // RP-2: until a reviewer has it, the report is honestly "waiting for a reviewer"; the sender is told nothing yet.
  await check('RP-2', 'The reporter sees it waiting; the sender is told nothing while it is open', async () => {
    await reporter.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
    const waiting = ((await reporter.locator('[data-my-reports]').textContent()) ?? '').includes('Waiting for a reviewer');
    stage = 'sign in as sender';
    await signIn(sender, SENDER);
    await sender.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
    const told = !!(await sender.$('[data-notices]'));
    return [waiting && !told, `reporter sees "Waiting for a reviewer": ${waiting}; sender has a notice: ${told}`];
  }, reporter);

  const fx = spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), 'test', 'db', 'supabase/tests/report-fixture'], { cwd: ROOT, encoding: 'utf8' });
  record('RP-FX', 'CI fixture: safety reviewer role bound to the enrolled factor; the report assigned', fx.status === 0, `exit ${fx.status}`);

  // RP-3: the reviewer steps up with a real code and reads exactly the one reported message.
  await check('RP-3', 'Safety reviewer: step-up, then exactly the reported message (nothing else from the conversation)', async () => {
    stage = 'sign in as reviewer';
    await signIn(reviewer, REVIEWER);
    await reviewer.goto(SITE + '/guild/safety', { waitUntil: 'networkidle' });
    const stepUp = new URL(reviewer.url()).pathname === '/auth/mfa';
    await nextStep();
    await reviewer.fill('#step-up-code', totp(secret));
    await Promise.all([reviewer.waitForURL((u) => u.pathname === '/guild/safety', { timeout: 20000 }), reviewer.keyboard.press('Enter')]);
    await reviewer.locator('[data-safety-cases] a').first().click();
    await reviewer.waitForSelector('[data-reported-message]', { timeout: 20000 });
    const shown = ((await reviewer.textContent('[data-reported-message]')) ?? '').includes(REPORTED);
    const text = await mainText(reviewer);
    const onlyOne = !text.includes(OTHER);
    const note = text.includes('This keeps happening.');
    const axe = await axeSerious(reviewer);
    return [stepUp && shown && onlyOne && note && axe.length === 0,
      `step-up asked: ${stepUp}; reported message shown: ${shown}; other message absent: ${onlyOne}; reporter's note: ${note}; axe serious: ${axe.length}`];
  }, reviewer);

  // RP-4: close with an outcome.
  await check('RP-4', 'The reviewer closes the report with an outcome', async () => {
    const form = reviewer.locator('[data-close-report]');
    await form.getByRole('radio', { name: 'Guidance given to the member' }).check();
    await form.getByRole('button', { name: 'Close report' }).click();
    // The page refreshes after closing and shows the outcome in place of the form.
    await waitFor(reviewer, () => document.querySelector('main')?.textContent?.includes('Closed. Outcome: Guidance given to the member'));
    return [true, 'closed'];
  }, reviewer);

  // RP-5: both are told at closing; the sender learns the rule and the outcome, never who reported.
  await check('RP-5', 'Notices: the reporter gets the outcome; the sender gets the rule and outcome, not the reporter', async () => {
    await reporter.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
    const r = ((await reporter.locator('[data-notices]').textContent()) ?? '').replace(/\s+/g, ' ');
    await sender.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
    const s = ((await sender.locator('[data-notices]').textContent()) ?? '').replace(/\s+/g, ' ');
    const ok = r.includes('is closed. Outcome: Guidance given to the member') && s.includes('Harassment or bullying') &&
      s.includes('Guidance given to the member') && !/Halima/i.test(s);
    return [ok, `reporter: "${r.slice(0, 90)}"; sender: "${s.slice(0, 140)}"`];
  }, sender);

  // RP-6: anyone else opening the case is refused.
  await check('RP-6', 'A member without the role cannot open the case', async () => {
    const href = await reviewer.url();
    await sender.goto(href, { waitUntil: 'networkidle' });
    const text = await mainText(sender);
    return [!text.includes(REPORTED) && text.includes('You need the Guild safety reviewer role'), `refused, message not shown: ${!text.includes(REPORTED)}`];
  }, sender);
} finally {
  if (pod) {
    await reporterApi?.rpc('leave_pod', { p_pod: pod });
    await senderApi?.rpc('close_pod', { p_pod: pod });
  }
  await reporterApi?.auth.signOut({ scope: 'local' });
  await senderApi?.auth.signOut({ scope: 'local' });
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'reports-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nReport real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures || results.length === 0 ? 1 : 0;
