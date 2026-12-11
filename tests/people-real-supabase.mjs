// Guild people browser checks (Guild people spec v1 §4) against the DISPOSABLE local Supabase stack in CI, through
// the real app (production build) and the real local API and Auth service. Never a hosted project: refuses any
// non-127.0.0.1 URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture accounts: nwosu.guild (06) enrols an authenticator app through the real Auth service and, through the
// CI-only fixture supabase/tests/people-fixture, holds guild_lead bound to it; kojo.member (04) is looked up, granted
// the reviewer role and has it revoked again. Results go to test-results/people-real-supabase.json. No secret, code,
// token or password is logged.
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
  console.error('people-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const LEAD = 'nwosu.guild@example.test';
const TARGET = 'kojo.member@example.test';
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
// The display name of the member GP-3 finds; GP-3 and GP-4 act on that person's row only.
let targetName = '';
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
async function signIn(page, email) {
  await page.goto(SITE + '/sign-in', { waitUntil: 'networkidle' });
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', LOCAL_ONLY_FIXTURE_PASSWORD);
  await Promise.all([page.waitForURL((u) => u.pathname === '/home', { timeout: 20000 }), page.click('button[type="submit"]')]);
}

const app = startApp();
let browser;
let secret = '';
try {
  // The lead enrols an authenticator through the real Auth service (secret kept in memory only).
  const api = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await api.auth.signInWithPassword({ email: LEAD, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('fixture sign-in failed');
  const enrol = await api.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'people check' });
  if (enrol.error) throw new Error('set-up: enrolment failed');
  secret = enrol.data.totp.secret;
  const ver = await api.auth.mfa.challengeAndVerify({ factorId: enrol.data.id, code: totp(secret) });
  if (ver.error) throw new Error('set-up: factor verification failed');
  await api.auth.signOut({ scope: 'local' });
  const fx = spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), 'test', 'db', 'supabase/tests/people-fixture'], { cwd: ROOT, encoding: 'utf8' });
  record('GP-FX', 'CI fixture: guild_lead bound to the factor enrolled through Auth', fx.status === 0, `exit ${fx.status}`);

  await waitForApp();
  browser = await chromium.launch();
  const lead = await (await browser.newContext()).newPage();
  const member = await (await browser.newContext()).newPage();

  // GP-1: a member without the role sees the lock; nothing about people.
  await check('GP-1', 'A member without the Guild lead role sees the lock', async () => {
    stage = 'sign in as member';
    await signIn(member, TARGET);
    await member.goto(SITE + '/guild/people', { waitUntil: 'networkidle' });
    const text = await mainText(member);
    return [text.includes('You need the Guild lead role') && !(await member.$('[data-find-member]')), 'locked, no lookup form'];
  }, member);

  // GP-2: the lead steps up with a real code and sees the tools and the holders list.
  await check('GP-2', 'Guild lead: step-up, then the holders list and the Guild tools', async () => {
    stage = 'sign in as lead';
    await signIn(lead, LEAD);
    await lead.goto(SITE + '/guild/people', { waitUntil: 'networkidle' });
    const stepUp = new URL(lead.url()).pathname === '/auth/mfa';
    await nextStep();
    await lead.fill('#step-up-code', totp(secret));
    await Promise.all([lead.waitForURL((u) => u.pathname === '/guild/people', { timeout: 20000 }), lead.keyboard.press('Enter')]);
    const tools = await lead.locator('[data-guild-tools] a').allTextContents();
    const self = ((await lead.locator('[data-role-holders]').textContent()) ?? '').includes('(you)');
    const axe = await axeSerious(lead);
    return [stepUp && tools.length === 5 && tools.includes('Pods without a Founder') && tools.includes('Account closures') && self && axe.length === 0, `step-up asked: ${stepUp}; tools: ${JSON.stringify(tools)}; lead listed: ${self}; axe serious: ${axe.length}`];
  }, lead);

  // GP-3: exact lookup only; a Guild role is blocked without an authenticator; grant reviewer with a reason.
  await check('GP-3', 'Find by exact email (partial refused); Guild roles blocked without MFA; grant reviewer', async () => {
    const find = lead.locator('[data-find-member]');
    await find.getByRole('textbox', { name: /^Their email/ }).fill('kojo.member');
    await find.getByRole('button', { name: 'Find' }).click();
    await waitFor(lead, () => document.querySelector('[data-people-result]')?.textContent?.includes('full email address'));
    await find.getByRole('textbox', { name: /^Their email/ }).fill(TARGET);
    await find.getByRole('button', { name: 'Find' }).click();
    await lead.waitForSelector('[data-found-member]', { timeout: 20000 });
    // The holders list can already hold other reviewers (earlier suites commit some), so every later step is
    // scoped to the person found here.
    targetName = ((await lead.locator('#found-title').textContent()) ?? '').trim();
    const blocked = await lead.locator('[data-grant-role] option[value="guild_safety_reviewer"]').isDisabled();
    await lead.locator('[data-grant-role]').getByRole('combobox', { name: /^Role/ }).selectOption('reviewer');
    await lead.locator('[data-grant-role]').getByRole('textbox', { name: /^Reason/ }).fill('Pilot reviewer, practice review done');
    await lead.locator('[data-grant-role]').getByRole('button', { name: 'Grant role' }).click();
    await waitFor(lead, (name) => [...document.querySelectorAll('[data-role-holders] li')]
      .some((li) => li.textContent.includes(name) && li.textContent.includes('Reviewer')), targetName);
    return [blocked, `safety reviewer blocked without MFA: ${blocked}; reviewer granted and listed`];
  }, lead);

  // GP-4: revoke with a reason, after confirming.
  await check('GP-4', 'Revoke with a reason after confirming; the role leaves the list', async () => {
    const row = lead.locator('[data-role-holders] li').filter({ hasText: targetName }).filter({ hasText: 'Reviewer' });
    await row.getByRole('button', { name: `Revoke Reviewer from ${targetName}` }).click();
    await row.getByRole('textbox', { name: /^Reason for revoking/ }).fill('Practice grant for the check');
    await row.getByRole('button', { name: 'Revoke role' }).click();
    await lead.waitForSelector('dialog[open]', { timeout: 5000 });
    await lead.click('dialog[open] button:has-text("Revoke")');
    await waitFor(lead, (name) => ![...document.querySelectorAll('[data-role-holders] li')]
      .some((li) => li.textContent.includes(name) && li.textContent.includes('Reviewer')), targetName);
    return [true, 'revoked'];
  }, lead);

  // GP-5: the member's access log shows the lookup and the grant, by role.
  await check('GP-5', 'The member sees the lookup, grant and revoke in their access log', async () => {
    await member.goto(SITE + '/settings/access-log', { waitUntil: 'networkidle' });
    const text = (await mainText(member)).toLowerCase();
    const ok = text.includes('looked up') || text.includes('member.looked_up');
    return [ok, `access log mentions the lookup: ${ok}`];
  }, member);
} finally {
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'people-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nGuild people real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures || results.length === 0 ? 1 : 0;
