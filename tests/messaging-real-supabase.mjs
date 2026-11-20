// Fa messaging browser checks (F spec v1 §4) against the DISPOSABLE local Supabase stack in CI, through the real
// app (production build) and the real local API and Auth service. Never a hosted project: refuses any non-127.0.0.1
// URL. The app's own output is captured so that MS-7 can show no message text reaches the logs (8.6-7).
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture accounts: kojo.member (04) founds a Pod; halima.reviewer (05) joins it; outsider (10) is not a member.
// The Pod is set up through the API (E2a functions) and closed at the end. Results go to
// test-results/messaging-real-supabase.json. No password or token is logged.
import AxeBuilder from '@axe-core/playwright';
import { createClient } from '@supabase/supabase-js';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../scripts/db/seed-test-users.mjs';

const AUTH = process.env.C1_LOCAL_AUTH_URL ?? '';
const KEY = process.env.C1_LOCAL_AUTH_KEY ?? '';
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(AUTH) || !KEY) {
  console.error('messaging-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const FOUNDER = 'kojo.member@example.test';
const MEMBER = 'halima.reviewer@example.test';
const OUTSIDER = 'outsider@example.test';
const POD = 'Message practice';
const MARKER = `marker-${randomBytes(6).toString('hex')}`; // sent in a message; must never appear in the app's output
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

let appOutput = '';
function startApp() {
  const child = spawn(process.execPath, [join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', '3000'], {
    cwd: ROOT,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', SUPABASE_URL: AUTH, SUPABASE_PUBLISHABLE_KEY: KEY, SITE_URL: SITE, AUTH_CLIENT_IP_HEADER: 'x-real-ip' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (d) => (appOutput += d));
  child.stderr.on('data', (d) => (appOutput += d));
  return child;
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
/** The Pod conversation's address, read from the Inbox list. */
async function podConversationPath(page) {
  await page.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
  const href = await page.locator('[data-conversations] a', { hasText: POD }).first().getAttribute('href');
  if (!href) throw new Error('Pod conversation not in the Inbox');
  return href;
}

const app = startApp();
let browser;
let founderApi;
let memberApi;
let pod = '';
let direct = '';
try {
  founderApi = await apiAs(FOUNDER, 'Kojo');
  memberApi = await apiAs(MEMBER, 'Halima');
  await (await apiAs(OUTSIDER, 'Out Sider')).auth.signOut({ scope: 'local' });
  const created = await founderApi.rpc('create_pod', {
    p_name: POD, p_purpose: 'Practise clear, short messages with each other.', p_focus_skills: ['writing'],
    p_seats: 3, p_weekly_time: 'lt3', p_rhythm: 'async', p_label: 'builder',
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
  let podPath = '';

  // MS-1: before any message, the Inbox welcome (F2, 8.10-10) with the privacy note.
  await check('MS-1', 'Inbox first use: welcome and privacy note; the Pod conversation is listed', async () => {
    stage = 'sign in as Founder';
    await signIn(founder, FOUNDER);
    await founder.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
    const welcome = !!(await founder.$('[data-inbox-welcome]'));
    const text = await mainText(founder);
    podPath = await podConversationPath(founder);
    const axe = await axeSerious(founder);
    return [welcome && text.includes('The Guild cannot browse your conversations') && axe.length === 0,
      `welcome: ${welcome}; privacy note: ${text.includes('The Guild cannot browse')}; Pod conversation: ${podPath}; axe serious: ${axe.length}`];
  }, founder);

  // MS-2: a Pod message, sent by keyboard only; the other member sees it with an unread marker first.
  await check('MS-2', 'Send in the Pod conversation by keyboard; the member sees "1 unread" then the message', async () => {
    await founder.goto(SITE + podPath, { waitUntil: 'networkidle' });
    await founder.getByRole('textbox', { name: /^Message/ }).focus();
    await founder.keyboard.type(`Welcome to the Pod ${MARKER}`);
    await founder.locator('[data-composer] button[type="submit"]').focus();
    await founder.keyboard.press('Enter');
    await waitFor(founder, (m) => document.querySelector('[data-messages]')?.textContent?.includes(m), MARKER);
    const cleared = (await founder.getByRole('textbox', { name: /^Message/ }).inputValue()) === '';
    stage = 'sign in as member';
    await signIn(member, MEMBER);
    await member.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
    const unread = ((await member.locator('[data-conversations] li', { hasText: POD }).textContent()) ?? '').includes('1 unread');
    await member.goto(SITE + podPath, { waitUntil: 'networkidle' });
    const sees = (await mainText(member)).includes(MARKER);
    return [cleared && unread && sees, `composer cleared: ${cleared}; member's unread marker: ${unread}; member sees it: ${sees}`];
  }, founder);

  // MS-3: a direct message, only with Pod-mates (R-21).
  await check('MS-3', 'New message offers only Pod-mates; a direct conversation starts and works', async () => {
    await member.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
    const options = (await member.getByRole('combobox', { name: /^Message someone/ }).locator('option').allTextContents()).filter((o) => o !== 'Choose a person');
    await member.getByRole('combobox', { name: /^Message someone/ }).selectOption({ index: 1 });
    await Promise.all([member.waitForURL((u) => /^\/inbox\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 20000 }), member.getByRole('button', { name: 'Start conversation' }).click()]);
    direct = new URL(member.url()).pathname;
    await member.getByRole('textbox', { name: /^Message/ }).fill('Hello from Halima');
    await member.getByRole('button', { name: 'Send' }).click();
    await waitFor(member, () => document.querySelector('[data-messages]')?.textContent?.includes('Hello from Halima'));
    return [options.length === 1 && direct !== podPath, `offered: ${JSON.stringify(options)}; direct conversation: ${direct}`];
  }, member);

  // MS-4: block stops direct messages both ways; the blocked member is not told who; unblock restores.
  await check('MS-4', 'Block after confirming: neither side can send directly; Pod conversation unaffected; unblock', async () => {
    await founder.goto(SITE + direct, { waitUntil: 'networkidle' });
    await founder.getByRole('button', { name: /^Block / }).click();
    await founder.waitForSelector('dialog[open]', { timeout: 5000 });
    const warns = ((await founder.textContent('dialog[open]')) ?? '').includes('They are not told');
    await founder.click('dialog[open] button:has-text("Block")');
    await waitFor(founder, () => !!document.querySelector('[data-cannot-send]'));
    await member.goto(SITE + direct, { waitUntil: 'networkidle' });
    const memberCannot = !!(await member.$('[data-cannot-send]')) && !(await member.$('[data-composer]'));
    const notToldWho = !(await mainText(member)).includes('blocked you');
    await member.goto(SITE + podPath, { waitUntil: 'networkidle' });
    const podStill = !!(await member.$('[data-composer]'));
    await founder.goto(SITE + direct, { waitUntil: 'networkidle' });
    await founder.getByRole('button', { name: /^Unblock / }).click();
    await waitFor(founder, () => !!document.querySelector('[data-composer]'));
    return [warns && memberCannot && notToldWho && podStill,
      `dialog warns: ${warns}; member cannot send: ${memberCannot}; not told who: ${notToldWho}; Pod composer still there: ${podStill}; unblocked`];
  }, founder);

  // MS-5: anyone else gets 404 on both conversations.
  await check('MS-5', 'A non-member gets 404 on the Pod and the direct conversation', async () => {
    stage = 'sign in as outsider';
    await signIn(outsider, OUTSIDER);
    const a = await outsider.goto(SITE + podPath, { waitUntil: 'networkidle' });
    const b = await outsider.goto(SITE + direct, { waitUntil: 'networkidle' });
    const leaks = (await mainText(outsider)).includes(MARKER);
    return [a?.status() === 404 && b?.status() === 404 && !leaks, `HTTP ${a?.status()}, ${b?.status()}; message visible: ${leaks}`];
  }, outsider);

  // MS-6: phone width and axe on a conversation; links in messages are plain text (M-3).
  await check('MS-6', 'Phone width: no horizontal overflow; axe; a link in a message is not clickable', async () => {
    await member.setViewportSize({ width: 390, height: 844 });
    await member.goto(SITE + direct, { waitUntil: 'networkidle' });
    await member.getByRole('textbox', { name: /^Message/ }).fill('See https://example.com/notes');
    await member.getByRole('button', { name: 'Send' }).click();
    await waitFor(member, () => document.querySelector('[data-messages]')?.textContent?.includes('example.com/notes'));
    const linked = await member.locator('[data-messages] a').count();
    const sw = await member.evaluate(() => document.documentElement.scrollWidth);
    const axe = await axeSerious(member);
    return [linked === 0 && sw <= 390 && axe.length === 0, `links made clickable: ${linked}; scrollWidth ${sw}; axe serious: ${axe.length}`];
  }, member);
} finally {
  if (pod) {
    await memberApi?.rpc('leave_pod', { p_pod: pod });
    await founderApi?.rpc('close_pod', { p_pod: pod });
  }
  await memberApi?.auth.signOut({ scope: 'local' });
  await founderApi?.auth.signOut({ scope: 'local' });
  await browser?.close();
  app.kill();
}

// MS-7: the message marker never reached the app's own output (8.6-7). Recorded only if the marker was sent.
if (results.some((r) => r.id === 'MS-2' && r.status === 'pass')) {
  record('MS-7', 'No message text in the app’s logs (8.6-7)', !appOutput.includes(MARKER), `${appOutput.length} characters of app output checked`);
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'messaging-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nMessaging real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures || results.length === 0 ? 1 : 0;
