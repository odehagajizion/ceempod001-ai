// D2 review browser checks (D2 spec v1 §3) against the DISPOSABLE local Supabase stack in CI,
// through the real app (production build) and the real local API and Auth service. Never a hosted project:
// refuses any non-127.0.0.1 URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture accounts: ife.member (03), the member, finishes onboarding and submits evidence through the API; the
// CI-only fixture supabase/tests/review-fixture then makes amara.member (01) a reviewer and assigns the evidence to
// her. The Guild lead's assign screen is not driven here (it needs an authenticator-app sign-in); its rules are
// proven in pgTAP 105. Results go to test-results/review-real-supabase.json. No password or token is logged.
import AxeBuilder from '@axe-core/playwright';
import { createClient } from '@supabase/supabase-js';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../scripts/db/seed-test-users.mjs';

const AUTH = process.env.C1_LOCAL_AUTH_URL ?? '';
const KEY = process.env.C1_LOCAL_AUTH_KEY ?? '';
if (!/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(AUTH) || !KEY) {
  console.error('review-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const MEMBER = 'ife.member@example.test';
const REVIEWER = 'amara.member@example.test';
const EMAIL = MEMBER;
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
    const a = await c.rpc('save_onboarding_step', { p_step: 1, p_answers: { display_name: 'Ife' } });
    const b = await c.rpc('complete_onboarding', { p_conduct_version: 'draft-1', p_time_zone: 'Africa/Lagos' });
    if (a.error || b.error) throw new Error('fixture onboarding failed');
  }
  await c.auth.signOut({ scope: 'local' }); // this client only
}


const outcome = async (page) =>
  ((await page.locator('[data-review-result]').first().textContent({ timeout: 15000 }).catch(() => '')) ?? '').trim();

/** The member's goal and one completed piece of evidence, through the D1 functions (real session, public key). */
async function memberSubmits() {
  const c = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email: MEMBER, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('member sign-in failed');
  const active = await c.from('learning_goals').select('id').eq('status', 'active').maybeSingle();
  if (!active.data) {
    const g = await c.rpc('create_goal', { p_title: 'Interview users well', p_focus_skill: 'research', p_why: null });
    if (g.error) throw new Error('could not create the goal');
  }
  const e = await c.rpc('save_evidence', {
    p_evidence: null,
    p_fields: { title: 'Interview notes', links: ['https://example.com/notes'], summary: 'I interviewed two people and wrote up what I learned.' },
  });
  if (e.error) throw new Error('could not save evidence');
  const sub = await c.rpc('submit_evidence', { p_evidence: e.data });
  if (sub.error) throw new Error('could not submit evidence');
  await c.auth.signOut({ scope: 'local' }); // this client only
}
async function signIn(page, email) {
  await page.goto(SITE + '/sign-in', { waitUntil: 'networkidle' });
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', LOCAL_ONLY_FIXTURE_PASSWORD);
  await Promise.all([page.waitForURL((u) => u.pathname === '/home', { timeout: 20000 }), page.click('button[type="submit"]')]);
}

const app = startApp();
let browser;
try {
  await ensureOnboarded();
  await memberSubmits();
  const fixture = spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), 'test', 'db', 'supabase/tests/review-fixture'], { cwd: ROOT, encoding: 'utf8' });
  record('RV-FX', 'CI fixture: reviewer role for amara and an assignment of the member evidence', fixture.status === 0, `exit ${fixture.status}`);
  await waitForApp();
  browser = await chromium.launch();

  const reviewer = await (await browser.newContext()).newPage();
  // RV-1: the reviewer sees the assignment and the case record (member's name, goal, skill, evidence only).
  await check('RV-1', 'Reviewer: Reviews link, queue, and the case record', async () => {
    stage = 'sign in as reviewer';
    await signIn(reviewer, REVIEWER);
    await reviewer.click('button:has-text("Account")');
    const link = !!(await reviewer.$('a[href="/review"]'));
    await reviewer.goto(SITE + '/review', { waitUntil: 'networkidle' });
    const axe = await axeSerious(reviewer);
    stage = 'open case';
    await reviewer.click('[data-review-list] a');
    await reviewer.waitForURL((u) => u.pathname.startsWith('/review/'));
    const lead = ((await reviewer.textContent('main header')) ?? '').trim();
    return [link && axe.length === 0 && lead.includes('For Ife') && lead.includes('Interview users well'),
      `account menu link: ${link}; axe serious: ${axe.length}; "${lead.replace(/\s+/g, ' ').slice(0, 120)}"`];
  }, reviewer);

  // RV-2: sending is refused until all four ratings, a decision and feedback; then confirm and send; a correction.
  await check('RV-2', 'Reviewer: incomplete send refused; confirmation; sent; correction appended', async () => {
    stage = 'send empty';
    await reviewer.click('button:has-text("Send review")');
    await reviewer.waitForSelector('dialog[open]', { timeout: 5000 });
    const warns = ((await reviewer.textContent('dialog[open]')) ?? '').includes('You cannot edit it afterwards');
    await reviewer.click('dialog[open] button:has-text("Send review")');
    const refused = (await outcome(reviewer)).includes('Check it');
    stage = 'rate and send';
    for (let i = 1; i <= 4; i++) await reviewer.locator(`input[name="rating_${i}"][value="${i === 4 ? 'not_yet' : 'meets'}"]`).check();
    await reviewer.locator('input[name="decision"][value="not_yet"]').check();
    await reviewer.getByLabel('Feedback').fill('A good start. Add how you asked for consent.');
    await reviewer.click('button:has-text("Send review")');
    await reviewer.waitForSelector('dialog[open]', { timeout: 5000 });
    await reviewer.click('dialog[open] button:has-text("Send review")');
    await reviewer.waitForSelector('[data-sent-review]', { timeout: 20000 });
    stage = 'correction';
    await reviewer.getByRole('textbox', { name: 'Add a correction' }).fill('I meant: one line on consent is enough.');
    await reviewer.click('button:has-text("Add correction")');
    await reviewer.waitForFunction(() => document.querySelector('[aria-label="Corrections"]')?.textContent?.includes('one line on consent'), null, { timeout: 20000 });
    return [warns && refused, `confirmation warns: ${warns}; incomplete refused: ${refused}; sent and corrected`];
  }, reviewer);

  // RV-3: the member sees the decision and correction, never the reviewer's name, and can start a revision.
  const member = await (await browser.newContext()).newPage();
  await check('RV-3', 'Member: "Reviewed: Not yet", feedback and correction, reviewer not named; start a revised version', async () => {
    stage = 'sign in as member';
    await signIn(member, MEMBER);
    await member.goto(SITE + '/learn', { waitUntil: 'networkidle' });
    const panel = (await member.textContent('[data-member-review]')) ?? '';
    const tag = ((await member.textContent('[data-evidence="completed"]')) ?? '').includes('Reviewed: Not yet');
    const named = /amara/i.test((await member.textContent('main')) ?? '');
    const axe = await axeSerious(member);
    stage = 'revise';
    await member.click('button:has-text("Start a revised version")');
    await member.waitForSelector('[data-evidence="draft"]', { timeout: 20000 });
    return [tag && panel.includes('Add how you asked for consent') && panel.includes('one line on consent') && !named && axe.length === 0,
      `tag: ${tag}; feedback shown: ${panel.includes('consent')}; reviewer named: ${named}; axe serious: ${axe.length}; revised draft added`];
  }, member);

  // RV-4: the member's access log shows the review by role.
  await check('RV-4', 'Member access log: review actions by role, no reviewer name', async () => {
    await member.goto(SITE + '/settings/access-log', { waitUntil: 'networkidle' });
    const actors = await member.$$eval('[data-action^="review."]', (ls) => [...new Set(ls.map((l) => l.getAttribute('data-actor')))].sort());
    const named = /amara/i.test((await member.textContent('main')) ?? '');
    return [actors.includes('reviewer') && !named, `actors ${JSON.stringify(actors)}; reviewer named: ${named}`];
  }, member);

  // RV-5 (D3): levels on Learn ("not yet" raised nothing), and the new "Skill levels" row asks before sharing.
  await check('RV-5', 'D3: Learn shows Research at Exploring after "not yet"; sharing Skill levels asks first', async () => {
    stage = 'levels on learn';
    await member.goto(SITE + '/learn', { waitUntil: 'networkidle' });
    const research = ((await member.textContent('[data-levels] [data-skill="research"]')) ?? '').trim();
    stage = 'share levels';
    await member.goto(SITE + '/settings/privacy', { waitUntil: 'networkidle' });
    await member.getByLabel('Who can see your skill levels?').selectOption('all_members');
    const asked = await member.waitForSelector('dialog[open]', { timeout: 5000 }).then(() => true, () => false);
    if (asked) await member.click('dialog[open] button:has-text("Cancel")');
    return [research.includes('Exploring') && asked, `research row "${research}"; widening asked first: ${asked}`];
  }, member);

  // RV-6 (D4): the member appeals the "Not yet" after confirming; it shows as under appeal.
  await check('RV-6', 'D4: member appeals the decision after a confirmation', async () => {
    stage = 'appeal';
    await member.goto(SITE + '/learn', { waitUntil: 'networkidle' });
    await member.getByLabel('Why should this be looked at again?').fill('I added a line on consent to the notes.');
    await member.click('button:has-text("Appeal this decision")');
    await member.waitForSelector('dialog[open]', { timeout: 5000 });
    const warns = ((await member.textContent('dialog[open]')) ?? '').includes('No skill level is reduced');
    await member.click('dialog[open] button:has-text("Send appeal")');
    await member.waitForSelector('[data-appeal="filed"]', { timeout: 20000 });
    return [warns, `confirmation explains the rules: ${warns}; appeal filed`];
  }, member);

  // RV-7 (D4): the independent decider (CI fixture assignment) upholds with reasoning.
  const fx = spawnSync(process.execPath, [join(ROOT, 'scripts', 'db', 'run-supabase.mjs'), 'test', 'db', 'supabase/tests/appeal-fixture'], { cwd: ROOT, encoding: 'utf8' });
  record('RV-FX2', 'CI fixture: reviewer role for tunde and the appeal assigned to him', fx.status === 0, `exit ${fx.status}`);
  const decider = await (await browser.newContext()).newPage();
  await check('RV-7', 'D4: the decider sees the original review and reason, and upholds after confirming', async () => {
    stage = 'sign in as decider';
    await signIn(decider, 'tunde.founder@example.test');
    await decider.goto(SITE + '/review', { waitUntil: 'networkidle' });
    await decider.click('[data-appeal-list] a');
    await decider.waitForURL((u) => u.pathname.startsWith('/review/appeal/'));
    const main = (await decider.textContent('main')) ?? '';
    const sees = main.includes('I added a line on consent') && main.includes('Add how you asked for consent');
    const axe = await axeSerious(decider);
    stage = 'decide';
    await decider.locator('input[name="outcome"][value="upheld"]').check();
    await decider.getByLabel('Your reasoning').fill('The notes now cover consent.');
    await decider.click('button:has-text("Send decision")');
    await decider.waitForSelector('dialog[open]', { timeout: 5000 });
    await decider.click('dialog[open] button:has-text("Send decision")');
    await decider.waitForSelector('[data-appeal-decided]', { timeout: 20000 });
    return [sees && axe.length === 0, `sees reason and original review: ${sees}; axe serious: ${axe.length}; decided`];
  }, decider);

  // RV-8 (D4): the member sees "Appeal upheld" (decider not named), the original review, and the level raised.
  await check('RV-8', 'D4: member sees the upheld appeal, the original review, and Research at Practising', async () => {
    await member.goto(SITE + '/learn', { waitUntil: 'networkidle' });
    const main = (await member.textContent('main')) ?? '';
    const upheld = main.includes('Appeal upheld');
    const original = main.includes('Add how you asked for consent');
    const named = /tunde/i.test(main);
    const research = ((await member.textContent('[data-levels] [data-skill="research"]')) ?? '').includes('Practising');
    return [upheld && original && !named && research, `upheld: ${upheld}; original review shown: ${original}; decider named: ${named}; Research at Practising: ${research}`];
  }, member);
} finally {
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'review-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nReview real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures || results.length === 0 ? 1 : 0;
