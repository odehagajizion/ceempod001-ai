// E1 + H3 venture browser checks (spec v1) against the DISPOSABLE local Supabase stack in CI, through the real app
// (production build) and the real local API and Auth service. Never a hosted project: refuses any non-127.0.0.1 URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture accounts: eze.safety (07) applies; lead.guild (09) enrols an authenticator app through the real Auth service
// and, through the CI-only fixture supabase/tests/venture-fixture, holds guild_lead bound to it (the MFA checks, which
// run earlier, leave it without a factor); amara.member (01) has no Guild role. Results go to
// test-results/ventures-real-supabase.json. No secret, code, token or password is logged.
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
  console.error('ventures-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const APPLICANT = 'eze.safety@example.test';
const LEAD = 'lead.guild@example.test';
const OTHER = 'amara.member@example.test';
const NAME = 'Water ledger';
const NOTE = 'Confidential: strong problem, unclear who tested it.';
const FEEDBACK = 'Clear problem. Please describe who tried the prototype and what they told you.';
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
/** Only the applicant's own list: the status guide below it names every status. */
const listText = async (page) =>
  ((await page.locator('ul[aria-label="Your applications"]').textContent({ timeout: 10000 })) ?? '').replace(/\s+/g, ' ');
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
async function signIn(page, email) {
  await page.goto(SITE + '/sign-in', { waitUntil: 'networkidle' });
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', LOCAL_ONLY_FIXTURE_PASSWORD);
  await Promise.all([page.waitForURL((u) => u.pathname === '/home', { timeout: 20000 }), page.click('button[type="submit"]')]);
}
const cont = (page) => page.click('button:has-text("Continue")');
/** Records a decision on the open review page and waits until the page shows the new state (`after`). */
async function decide(page, outcome, feedback, after) {
  await page.getByRole('radio', { name: new RegExp(`^${outcome}`) }).check();
  await page.getByLabel('Feedback for the applicant').fill(feedback);
  await page.click('button:has-text("Review decision")');
  await page.waitForSelector('dialog[open]', { timeout: 10000 });
  await page.click('dialog[open] button:has-text("Record")');
  await waitFor(page, (t) => document.querySelector('main')?.textContent?.includes(t), after);
}

const app = startApp();
let browser;
let secret = '';
try {
  // The lead enrols an authenticator through the real Auth service (secret kept in memory only).
  const api = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await api.auth.signInWithPassword({ email: LEAD, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('fixture sign-in failed');
  const enrol = await api.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'venture check' });
  if (enrol.error) throw new Error('set-up: enrolment failed');
  secret = enrol.data.totp.secret;
  const ver = await api.auth.mfa.challengeAndVerify({ factorId: enrol.data.id, code: totp(secret) });
  if (ver.error) throw new Error('set-up: factor verification failed');
  await api.auth.signOut({ scope: 'local' });
  const fx = spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), 'test', 'db', 'supabase/tests/venture-fixture'], { cwd: ROOT, encoding: 'utf8' });
  record('VN-FX', 'CI fixture: guild_lead bound to the factor enrolled through Auth', fx.status === 0, `exit ${fx.status}`);

  await waitForApp();
  browser = await chromium.launch();
  const applicant = await (await browser.newContext()).newPage();
  const lead = await (await browser.newContext()).newPage();
  const other = await (await browser.newContext()).newPage();

  // VN-1: the applicant sends a proposal through the five steps; it is listed as submitted.
  await check('VN-1', 'Apply through the five steps; My applications lists it as submitted', async () => {
    stage = 'sign in as applicant';
    await signIn(applicant, APPLICANT);
    await applicant.goto(SITE + '/ventures/apply', { waitUntil: 'networkidle' });
    const axe = await axeSerious(applicant);
    stage = 'fill';
    await applicant.getByLabel('Venture name').fill(NAME);
    await applicant.getByLabel('One-sentence summary').fill('A shared ledger of water points, kept by the people who use them.');
    await applicant.getByRole('checkbox', { name: 'Data and AI' }).check();
    await cont(applicant);
    await applicant.getByLabel('What problem does it solve, and who has it?').fill('People walk far to water points that turn out to be broken or dry.');
    await applicant.getByLabel('How will you approach it?').fill('Start with one ward: a report form and a weekly check with two volunteers.');
    await cont(applicant);
    await applicant.getByRole('radio', { name: /^An idea/ }).check();
    await applicant.getByRole('radio', { name: 'Just me so far' }).check();
    await cont(applicant);
    await applicant.getByRole('checkbox', { name: 'Teammates to build with' }).check();
    await cont(applicant);
    await applicant.getByRole('checkbox', { name: /accurate/ }).check();
    await applicant.getByRole('checkbox', { name: /I understand the Guild reviews applications/ }).check();
    stage = 'submit';
    await Promise.all([
      applicant.waitForURL((u) => u.pathname === '/ventures/applications', { timeout: 20000 }),
      applicant.click('button:has-text("Submit application")'),
    ]);
    const text = await mainText(applicant);
    const list = await listText(applicant);
    return [axe.length === 0 && text.includes('Application sent to the Guild') && list.includes(NAME) && list.includes('Submitted'),
      `axe serious: ${axe.length}; sent notice: ${text.includes('Application sent to the Guild')}; listed: ${text.includes(NAME)}`];
  }, applicant);

  // VN-2: a member without a Guild role cannot see the queue.
  await check('VN-2', 'A member without a Guild role sees the lock, not the queue', async () => {
    await signIn(other, OTHER);
    await other.goto(SITE + '/guild', { waitUntil: 'networkidle' });
    const text = await mainText(other);
    return [text.includes('You need a Guild role to see this') && !text.includes(NAME), `locked: ${text.includes('You need a Guild role')}; name shown: ${text.includes(NAME)}`];
  }, other);

  // VN-3: the lead steps up, opens the application, starts the review, adds a note and requests changes.
  await check('VN-3', 'Guild lead: step-up, queue, start review, confidential note, request changes', async () => {
    stage = 'sign in as lead';
    await signIn(lead, LEAD);
    await lead.goto(SITE + '/guild', { waitUntil: 'networkidle' });
    const stepUp = new URL(lead.url()).pathname === '/auth/mfa';
    await nextStep();
    await lead.fill('#step-up-code', totp(secret));
    await Promise.all([lead.waitForURL((u) => u.pathname === '/guild', { timeout: 20000 }), lead.keyboard.press('Enter')]);
    stage = 'open from the queue';
    await Promise.all([lead.waitForURL((u) => u.pathname.startsWith('/guild/applications/'), { timeout: 20000 }), lead.click(`a:has-text("${NAME}")`)]);
    const axe = await axeSerious(lead);
    stage = 'start review';
    await lead.click('button:has-text("Start review")');
    // The page refreshes in review: the Start review panel is gone.
    await waitFor(lead, () => ![...document.querySelectorAll('button')].some((b) => /Start review|Starting/.test(b.textContent ?? '')));
    stage = 'note';
    await lead.getByLabel('Add a confidential note').fill(NOTE);
    await lead.click('button:has-text("Add note")');
    await waitFor(lead, (n) => document.querySelector('main')?.textContent?.includes(n), NOTE);
    stage = 'request changes';
    await decide(lead, 'Request changes', FEEDBACK, 'Waiting for the applicant');
    return [stepUp && axe.length === 0, `step-up asked: ${stepUp}; axe serious: ${axe.length}; review started, note saved, changes requested`];
  }, lead);

  // VN-4: the applicant sees the feedback (never the note), updates and resubmits.
  await check('VN-4', 'Applicant: feedback shown, note never shown; update and resubmit', async () => {
    await applicant.goto(SITE + '/ventures/applications', { waitUntil: 'networkidle' });
    const text = await mainText(applicant);
    const list = await listText(applicant);
    const sees = list.includes('Changes requested') && list.includes(FEEDBACK);
    const noNote = !text.includes('Confidential: strong problem');
    stage = 'resubmit';
    await Promise.all([applicant.waitForURL((u) => u.pathname === '/ventures/apply', { timeout: 20000 }), applicant.click('a:has-text("Update and resubmit")')]);
    const banner = (await mainText(applicant)).includes('The Guild asked for changes');
    const kept = (await applicant.getByLabel('Venture name').inputValue()) === NAME;
    await applicant.getByLabel('One-sentence summary').fill('A shared ledger of water points, tested with ten households.');
    for (let i = 0; i < 4; i++) await cont(applicant);
    await applicant.getByRole('checkbox', { name: /accurate/ }).check();
    await applicant.getByRole('checkbox', { name: /I understand the Guild reviews applications/ }).check();
    await Promise.all([
      applicant.waitForURL((u) => u.pathname === '/ventures/applications', { timeout: 20000 }),
      applicant.click('button:has-text("Submit updated application")'),
    ]);
    const after = await listText(applicant);
    return [sees && noNote && banner && kept && after.includes('Submitted'),
      `feedback shown: ${sees}; note hidden: ${noNote}; banner: ${banner}; answers kept: ${kept}; resubmitted: ${after.includes('Submitted')}`];
  }, applicant);

  // VN-5: the lead accepts; the applicant sees it and is pointed to starting a Pod.
  await check('VN-5', 'Lead accepts; the applicant sees "Accepted" with a way to start a Pod', async () => {
    await lead.reload({ waitUntil: 'networkidle' });
    await decide(lead, 'Accept', 'Accepted. The household testing answers our question; start the Pod next.', 'Decided: Accepted');
    await applicant.goto(SITE + '/ventures/applications', { waitUntil: 'networkidle' });
    const text = await listText(applicant);
    return [text.includes('Accepted') && text.includes('Start a Pod for it'), `accepted shown: ${text.includes('Accepted')}; Pod link: ${text.includes('Start a Pod for it')}`];
  }, applicant);
} finally {
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'ventures-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nVenture real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures ? 1 : 0;
