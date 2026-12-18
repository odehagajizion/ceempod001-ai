// E2a Pods browser checks (E2a spec v1 §4) against the DISPOSABLE local Supabase stack in CI, through the real app
// (production build) and the real local API and Auth service. Never a hosted project: refuses any non-127.0.0.1 URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture accounts: kojo.member (04) starts a Pod; halima.reviewer (05) asks to join; outsider (10) is not a member.
// tunde.founder (02) is the dashboard's waiting member (PD-2b): no fixture or earlier CI step puts that account in a
// Pod, unlike halima, whom the TEST lead fixture makes a member of "Lead test Pod" before this suite runs (PD-9).
// Each finishes onboarding first through the C2 functions if needed. The Pod is closed at the end. Results go to
// test-results/pods-real-supabase.json. No password or token is logged.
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
  console.error('pods-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const FOUNDER = 'kojo.member@example.test';
const JOINER = 'halima.reviewer@example.test';
const OUTSIDER = 'outsider@example.test';
const WAITER = 'tunde.founder@example.test';
const POD = 'Accessible city maps';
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
/** Waits until the page text includes `text` (the page re-renders after the server saves). */
const waitText = (page, text) =>
  page.waitForFunction((t) => document.querySelector('main')?.textContent?.includes(t), text, { timeout: 20000 });
const mainText = async (page) => ((await page.textContent('main')) ?? '').replace(/\s+/g, ' ');
/** The text of one part of the page, or '' when the page has no such part (no waiting for it to appear). */
const part = async (page, selector) => ((await (await page.$(selector))?.textContent()) ?? '').replace(/\s+/g, ' ');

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

/** Finishes a fixture's onboarding through the C2 functions when needed (real session, public key). */
async function ensureOnboarded(email, name) {
  const c = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('fixture sign-in failed');
  const m = await c.from('members').select('onboarding_completed_at').single();
  if (!m.data?.onboarding_completed_at) {
    const a = await c.rpc('save_onboarding_step', { p_step: 1, p_answers: { display_name: name } });
    const b = await c.rpc('complete_onboarding', { p_conduct_version: 'draft-1', p_time_zone: 'Africa/Lagos' });
    if (a.error || b.error) throw new Error('fixture onboarding failed');
  }
  await c.auth.signOut({ scope: 'local' }); // this client only
}
/** Runs `fn` with a real session for a fixture account (public key, so RLS and the database functions apply). */
async function asMember(email, fn) {
  const c = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('fixture sign-in failed');
  try {
    return await fn(c);
  } finally {
    await c.auth.signOut({ scope: 'local' }); // this client only
  }
}
async function signIn(page, email) {
  await page.goto(SITE + '/sign-in', { waitUntil: 'networkidle' });
  await page.fill('#auth-email', email);
  await page.fill('#auth-password', LOCAL_ONLY_FIXTURE_PASSWORD);
  await Promise.all([page.waitForURL((u) => u.pathname === '/home', { timeout: 20000 }), page.click('button[type="submit"]')]);
}

const app = startApp();
let browser;
let podPath = '';
try {
  await ensureOnboarded(FOUNDER, 'Kojo');
  await ensureOnboarded(JOINER, 'Halima');
  await ensureOnboarded(OUTSIDER, 'Out Sider');
  await ensureOnboarded(WAITER, 'Tunde');
  await waitForApp();
  browser = await chromium.launch();
  const founder = await (await browser.newContext()).newPage();
  const joiner = await (await browser.newContext()).newPage();
  const outsider = await (await browser.newContext()).newPage();
  const waiter = await (await browser.newContext()).newPage();

  // PD-1: start a Pod (errors first, by keyboard for the focus skills); the Founder lands on the Pod page.
  await check('PD-1', 'Start a Pod: errors first, then saved; the creator is its Founder', async () => {
    stage = 'sign in as Founder';
    await signIn(founder, FOUNDER);
    await founder.goto(SITE + '/pods/new', { waitUntil: 'networkidle' });
    const axe = await axeSerious(founder);
    await founder.click('form[aria-label="Start a Pod"] button[type="submit"]');
    await waitText(founder, 'Give the Pod a name.');
    stage = 'fill the form';
    await founder.getByLabel('Pod name').fill(POD);
    await founder.getByLabel('What will the Pod work on?').fill('Build a city map app that works well with screen readers.');
    await founder.getByRole('checkbox', { name: 'Design', exact: true }).focus();
    await founder.keyboard.press('Space');
    const byKeyboard = await founder.getByRole('checkbox', { name: 'Design', exact: true }).isChecked();
    await founder.getByRole('radio', { name: '3 to 6 hours a week' }).check();
    await founder.getByRole('radio', { name: 'A weekly check-in' }).check();
    await Promise.all([
      founder.waitForURL((u) => /^\/pods\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 20000 }),
      founder.click('form[aria-label="Start a Pod"] button[type="submit"]'),
    ]);
    podPath = new URL(founder.url()).pathname;
    const text = await mainText(founder);
    const ok = text.includes(POD) && text.includes('(you)') && text.includes('Founder') && text.includes('No requests waiting');
    return [axe.length === 0 && byKeyboard && ok, `axe serious: ${axe.length}; checkbox by keyboard: ${byKeyboard}; Pod page: ${ok} (${podPath})`];
  }, founder);

  // PD-2: a second member finds it in Discover (Founder by their profile rule) and asks to join.
  await check('PD-2', 'Discover: the card shows; Ask to join with a note; My Pods lists the request', async () => {
    stage = 'sign in as joiner';
    await signIn(joiner, JOINER);
    await joiner.goto(SITE + '/discover?skill=design', { waitUntil: 'networkidle' });
    const card = joiner.locator('[data-pod-card]', { hasText: POD });
    const cardText = ((await card.textContent()) ?? '').replace(/\s+/g, ' ');
    const shows = cardText.includes('2 of 3 seats open') || cardText.includes('of 4 seats open');
    const privateFounder = cardText.includes('Founder: A Ceempod member');
    const noFit = !/fits you|suggested/i.test(await mainText(joiner));
    await card.getByRole('button', { name: `Ask to join ${POD}` }).click();
    await card.getByLabel('A short note to the Founder').fill('I test maps with a screen reader every day.');
    await card.getByRole('radio', { name: /^Learner/ }).check();
    await card.getByRole('button', { name: 'Send request' }).click();
    // The page refreshes after the request: the card itself then says so (the form is gone).
    await joiner.waitForFunction((n) => [...document.querySelectorAll('[data-pod-card]')].some((c) => c.textContent.includes(n) && c.textContent.includes('You asked to join. The Founder decides.')), POD, { timeout: 20000 });
    const axe = await axeSerious(joiner);
    await joiner.goto(SITE + '/pods', { waitUntil: 'networkidle' });
    const listed = (await mainText(joiner)).includes(POD) && !!(await joiner.$('[data-my-requests]'));
    return [shows && privateFounder && noFit && listed && axe.length === 0,
      `card: "${cardText.slice(0, 160)}"; Founder private: ${privateFounder}; no fit labels: ${noFit}; My Pods lists it: ${listed}; axe serious: ${axe.length}`];
  }, joiner);

  // PD-2b: /home reads the same data. A member with no Pod (WAITER) who asks to join sees the request waiting; the
  // joiner's request is listed and the Pod is not shown as theirs; the Founder's /home counts the requests to answer.
  // WAITER withdraws afterwards (also after a failure) so the Founder has exactly the joiner's request again for PD-3.
  await check('PD-2b', 'Dashboard: a member with no Pod sees their request waiting on /home; the joiner\u2019s request is listed, not as a Pod; the Founder\u2019s /home counts requests', async () => {
    stage = 'the waiting member asks to join';
    const podId = podPath.split('/').pop();
    const requestId = await asMember(WAITER, async (c) => {
      const r = await c.rpc('request_to_join', { p_pod: podId, p_note: 'I would like to help with the maps.', p_label: 'learner' });
      if (r.error) throw new Error(`request_to_join failed: ${r.error.code}`);
      return r.data;
    });
    try {
      stage = 'sign in as the waiting member';
      await signIn(waiter, WAITER);
      await waiter.goto(SITE + '/home', { waitUntil: 'networkidle' });
      const wNoPod = !(await waiter.$('[data-dashboard-pods]')) && (await mainText(waiter)).includes('Your Pods');
      const wReq = (await part(waiter, '[data-dashboard-requests]')).includes(POD);
      const wMain = await mainText(waiter);
      const wWaiting = wMain.includes('Your request to join is waiting') && !wMain.includes('Find a Pod') && !wMain.includes('not connected yet');
      const wAxe = await axeSerious(waiter);
      stage = 'the joiner\u2019s /home';
      await joiner.goto(SITE + '/home', { waitUntil: 'networkidle' });
      const jReq = (await part(joiner, '[data-dashboard-requests]')).includes(POD);
      const jNotMember = !((await part(joiner, '[data-dashboard-pods]')).includes(POD));
      stage = 'the Founder\u2019s /home with two requests';
      await founder.goto(SITE + '/home', { waitUntil: 'networkidle' });
      const fTwo = await part(founder, '[data-dashboard-pods]');
      const fTwoOk = fTwo.includes(POD) && fTwo.includes('Founder') && fTwo.includes('2 requests to answer');
      const fNoNames = !/Halima|Tunde/.test(await mainText(founder));
      stage = 'the waiting member withdraws';
      await asMember(WAITER, async (c) => {
        const w = await c.rpc('withdraw_request', { p_request: requestId });
        if (w.error) throw new Error(`withdraw_request failed: ${w.error.code}`);
      });
      await founder.goto(SITE + '/home', { waitUntil: 'networkidle' });
      const fOne = await part(founder, '[data-dashboard-pods]');
      const fOneOk = fOne.includes(POD) && fOne.includes('1 request to answer');
      return [wNoPod && wReq && wWaiting && wAxe.length === 0 && jReq && jNotMember && fTwoOk && fOneOk && fNoNames,
        `waiting member: no Pod ${wNoPod}, request listed ${wReq}, waiting step ${wWaiting}, axe serious ${wAxe.length}; joiner: request listed ${jReq}, not shown as member ${jNotMember}; ` +
          `Founder: "${fTwo.slice(0, 120)}" then "${fOne.slice(0, 120)}", no member names ${fNoNames}`];
    } finally {
      // Best effort: if the check stopped before the withdrawal, take the request back so PD-3 sees one request.
      await asMember(WAITER, (c) => c.rpc('withdraw_request', { p_request: requestId })).catch(() => {});
    }
  }, waiter);

  // PD-3: the Founder sees the request with its note and accepts.
  await check('PD-3', 'Founder: the request shows with its note; Accept makes them a member', async () => {
    await founder.goto(SITE + podPath, { waitUntil: 'networkidle' });
    const note = (await mainText(founder)).includes('I test maps with a screen reader every day.');
    await founder.locator('[data-decide]').getByRole('button', { name: 'Accept' }).click();
    // The page refreshes after the decision: the request leaves the list.
    await founder.waitForFunction(() => !document.querySelector('[data-decide]'), null, { timeout: 20000 });
    await founder.goto(SITE + podPath, { waitUntil: 'networkidle' });
    const members = await founder.locator('[data-pod-members] li').count();
    return [note && members === 2, `note shown: ${note}; members now: ${members}`];
  }, founder);

  // PD-4: both members see the Pod; anyone else gets 404 (E2 acceptance).
  await check('PD-4', 'Members see each other in the Pod; a non-member gets 404', async () => {
    await joiner.goto(SITE + podPath, { waitUntil: 'networkidle' });
    const rows = await joiner.locator('[data-pod-members] li').allTextContents();
    const both = rows.length === 2 && rows.some((r) => r.includes('(you)') && r.includes('Learner')) && rows.some((r) => r.includes('Founder'));
    const noRequests = !(await joiner.$('[data-pod-requests]')) && !(await mainText(joiner)).includes('Requests to join');
    // E3: the skill coverage panel, counts only, from members who share their Skills row.
    const coverage = joiner.locator('[data-pod-coverage]');
    const coverageText = ((await coverage.textContent()) ?? '').replace(/\s+/g, ' ');
    const coverageOk = coverageText.includes('Skills in this Pod') && (await coverage.locator('[data-coverage-skill="design"] dt').textContent()) === 'Design' &&
      /Counted from the \d of 2 members|No member shares their skills with this Pod yet/.test(coverageText) &&
      coverageText.includes('Members who keep their skills private are not counted.') && !/Kojo|Halima|score|suggest/i.test(coverageText);
    const coverageAxe = await axeSerious(joiner);
    stage = 'sign in as outsider';
    await signIn(outsider, OUTSIDER);
    const res = await outsider.goto(SITE + podPath, { waitUntil: 'networkidle' });
    const hidden = res?.status() === 404 && !(await mainText(outsider)).includes(POD);
    return [both && noRequests && hidden && coverageOk && coverageAxe.length === 0,
      `members: ${JSON.stringify(rows.map((r) => r.replace(/\s+/g, ' ').trim()))}; no requests for a member: ${noRequests}; coverage: ${coverageOk} ("${coverageText.slice(0, 140)}"); axe serious: ${coverageAxe.length}; outsider: HTTP ${res?.status()}`];
  }, outsider);

  // PD-4b: once accepted, the Pod is on the member's /home; it never appears on a non-member's /home.
  await check('PD-4b', 'Dashboard: the new member\u2019s /home lists the Pod; the outsider\u2019s /home does not', async () => {
    await joiner.goto(SITE + '/home', { waitUntil: 'networkidle' });
    const jPods = (await part(joiner, '[data-dashboard-pods]')).replace(/\s+/g, ' ');
    const jOk = jPods.includes(POD) && jPods.includes('Learner') && !jPods.includes('request to answer');
    const jNoRequest = !((await part(joiner, '[data-dashboard-requests]')).includes(POD));
    await outsider.goto(SITE + '/home', { waitUntil: 'networkidle' });
    const oText = await mainText(outsider);
    const oHidden = !oText.includes(POD) && !/Kojo|Halima/.test(oText);
    return [jOk && jNoRequest && oHidden, `member: "${jPods.slice(0, 160)}", request gone ${jNoRequest}; outsider sees nothing of the Pod: ${oHidden}`];
  }, outsider);

  // PD-5: the member leaves after confirming; the Pod is then "not found" for them.
  await check('PD-5', 'Leave after confirming; then the Pod is 404 for the former member', async () => {
    await joiner.goto(SITE + podPath, { waitUntil: 'networkidle' });
    await joiner.click('button:has-text("Leave this Pod")');
    await joiner.waitForSelector('dialog[open]', { timeout: 5000 });
    const axe = await axeSerious(joiner);
    await Promise.all([joiner.waitForURL((u) => u.pathname === '/pods', { timeout: 20000 }), joiner.click('dialog[open] button:has-text("Leave this Pod")')]);
    const res = await joiner.goto(SITE + podPath, { waitUntil: 'networkidle' });
    return [res?.status() === 404 && axe.length === 0, `after leaving: HTTP ${res?.status()}; axe serious (dialog): ${axe.length}`];
  }, joiner);

  // PD-6: the Founder, alone again, closes the Pod; My Pods shows the first-use guidance.
  await check('PD-6', 'Founder alone: close the Pod; My Pods shows "Find your first Pod"', async () => {
    await founder.goto(SITE + podPath, { waitUntil: 'networkidle' });
    await founder.click('button:has-text("Close this Pod")');
    await founder.waitForSelector('dialog[open]', { timeout: 5000 });
    const warns = ((await founder.textContent('dialog[open]')) ?? '').includes('cannot be undone');
    await Promise.all([founder.waitForURL((u) => u.pathname === '/pods', { timeout: 20000 }), founder.click('dialog[open] button:has-text("Close this Pod")')]);
    const first = (await mainText(founder)).includes('Find your first Pod');
    const axe = await axeSerious(founder);
    return [warns && first && axe.length === 0, `dialog warns: ${warns}; first-use guidance: ${first}; axe serious: ${axe.length}`];
  }, founder);

  // PD-7 (C2.2): the two newer catalogue skills work as focus skills, and Discover's skill filter recognises them.
  await check('PD-7', 'Focus skills Product management and Business and entrepreneurship; Discover filters by them', async () => {
    const NEW_POD = 'Market stall plan';
    stage = 'start a Pod with the new skills';
    await founder.goto(SITE + '/pods/new', { waitUntil: 'networkidle' });
    await founder.getByLabel('Pod name').fill(NEW_POD);
    await founder.getByLabel('What will the Pod work on?').fill('Plan, cost and price a small market stall business together.');
    await founder.getByRole('checkbox', { name: 'Product management', exact: true }).check();
    await founder.getByRole('checkbox', { name: 'Business and entrepreneurship', exact: true }).check();
    await founder.getByRole('radio', { name: '3 to 6 hours a week' }).check();
    await founder.getByRole('radio', { name: 'A weekly check-in' }).check();
    await Promise.all([
      founder.waitForURL((u) => /^\/pods\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 20000 }),
      founder.click('form[aria-label="Start a Pod"] button[type="submit"]'),
    ]);
    const newPath = new URL(founder.url()).pathname;
    const podText = await mainText(founder);
    const named = podText.includes('Product management') && podText.includes('Business and entrepreneurship');
    stage = 'Discover by skill';
    await outsider.goto(SITE + '/discover?skill=business', { waitUntil: 'networkidle' });
    const filterValue = await outsider.getByLabel('Focus skill').inputValue();
    const card = outsider.locator('[data-pod-card]', { hasText: NEW_POD });
    const found = (await card.count()) === 1;
    const cardNames = found && ((await card.textContent()) ?? '').includes('Business and entrepreneurship');
    const axe = await axeSerious(outsider);
    await outsider.goto(SITE + '/discover?skill=design', { waitUntil: 'networkidle' });
    const notUnderDesign = (await outsider.locator('[data-pod-card]', { hasText: NEW_POD }).count()) === 0;
    stage = 'close it again';
    await founder.goto(SITE + newPath, { waitUntil: 'networkidle' });
    await founder.click('button:has-text("Close this Pod")');
    await founder.waitForSelector('dialog[open]', { timeout: 5000 });
    await Promise.all([founder.waitForURL((u) => u.pathname === '/pods', { timeout: 20000 }), founder.click('dialog[open] button:has-text("Close this Pod")')]);
    return [named && filterValue === 'business' && found && cardNames && notUnderDesign && axe.length === 0,
      `Pod page names both skills: ${named}; filter kept: ${filterValue}; found under Business: ${found} (card names it: ${cardNames}); not under Design: ${notUnderDesign}; axe serious: ${axe.length}`];
  }, outsider);

  // PD-8 (E3b): the whole suggestion flow, with the master switch ON (local TEST fixture only; it is OFF everywhere else).
  // The member shares Skills with all members and turns suggestions on; the Founder opens the Pod; the member sees it
  // suggested with reasons and asks to join; the Founder sees the same reasons, tagged, and declines; it is not suggested
  // again. Then everything is put back (suggestions off, Skills private, the Pod closed).
  await check('PD-8', 'Suggestions: shared skills, consent and an open Pod give a reasoned suggestion; asking is a request the Founder decides', async () => {
    const SPOD = 'Design study circle';
    const reason = 'You can contribute Design, a focus skill of this Pod.';
    stage = 'Founder starts a Pod open to suggestions';
    await founder.goto(SITE + '/pods/new', { waitUntil: 'networkidle' });
    await founder.getByLabel('Pod name').fill(SPOD);
    await founder.getByLabel('What will the Pod work on?').fill('Practise interface design together on small real briefs.');
    await founder.getByRole('checkbox', { name: 'Design', exact: true }).check();
    await founder.getByRole('radio', { name: '3 to 6 hours a week' }).check();
    await founder.getByRole('radio', { name: 'A weekly check-in' }).check();
    await Promise.all([
      founder.waitForURL((u) => /^\/pods\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 20000 }),
      founder.click('form[aria-label="Start a Pod"] button[type="submit"]'),
    ]);
    const sPath = new URL(founder.url()).pathname;
    const settings = founder.locator('[data-pod-suggestions]');
    await settings.getByRole('checkbox', { name: /^Open to suggested members/ }).check();
    await settings.getByRole('button', { name: 'Save' }).click();
    await founder.waitForFunction(() => document.querySelector('[data-pod-result]')?.textContent?.includes('Saved.'), null, { timeout: 20000 });
    stage = 'member: skills, sharing, consent';
    await outsider.goto(SITE + '/profile', { waitUntil: 'networkidle' });
    const skillsPanel = outsider.locator('[data-skills-panel]');
    await skillsPanel.getByRole('button', { name: 'Edit skills' }).click();
    await skillsPanel.locator('li[data-skill="design"]').getByRole('checkbox', { name: 'I can contribute this' }).check();
    await skillsPanel.getByRole('button', { name: 'Save skills' }).click();
    await outsider.waitForSelector('[data-skills-saved]', { timeout: 20000 });
    await outsider.goto(SITE + '/pods', { waitUntil: 'networkidle' });
    const beforeSharing = !(await outsider.$('[data-suggested-pods]'));
    await outsider.goto(SITE + '/settings/privacy', { waitUntil: 'networkidle' });
    await outsider.getByLabel('Who can see your skills, learning and interests?').selectOption('all_members');
    await outsider.waitForSelector('dialog[open]', { timeout: 5000 });
    await outsider.click('dialog[open] button:has-text("Share with all members")');
    await outsider.waitForFunction(() => document.body.textContent?.includes('is now visible to: All members'), null, { timeout: 20000 });
    await outsider.locator('[data-matching-consent]').getByRole('button', { name: 'Turn on Pod suggestions' }).click();
    await outsider.click('dialog[open] button:has-text("Turn on")');  // E3a (main) confirms turning on first
    await outsider.waitForFunction(() => document.querySelector('[data-matching-consent]')?.textContent?.includes('Saved. Pod suggestions are on.'), null, { timeout: 20000 });
    stage = 'member sees the suggestion';
    await outsider.goto(SITE + '/pods', { waitUntil: 'networkidle' });
    const card = outsider.locator('[data-suggestion]', { hasText: SPOD });
    const cardText = ((await card.textContent()) ?? '').replace(/\s+/g, ' ');
    const shown = (await card.count()) === 1 && cardText.includes(reason) && cardText.includes('Fits');
    const noRanks = !/score|rank|strong match|good match|possible match|mismatch|Kojo/i.test(await mainText(outsider));
    const axe = await axeSerious(outsider);
    stage = 'member asks to join from the suggestion';
    await card.getByRole('button', { name: `Ask to join ${SPOD}` }).click();
    await card.getByLabel('A short note to the Founder (optional)').fill('I would like to practise with you.');
    await card.getByRole('button', { name: 'Send request' }).click();
    await outsider.waitForFunction(() => document.body.textContent?.includes('Your requests to join'), null, { timeout: 20000 });
    const notMember = !(await mainText(outsider)).includes(`${SPOD} Learner`) && (await outsider.goto(SITE + sPath))?.status() === 404;
    stage = 'Founder sees the tag and reasons, and declines';
    await founder.goto(SITE + sPath, { waitUntil: 'networkidle' });
    const tagged = founder.locator('[data-pod-requests] li', { has: founder.locator('[data-suggested-request]') });
    const tagText = ((await tagged.textContent()) ?? '').replace(/\s+/g, ' ');
    const founderSees = (await tagged.count()) === 1 && tagText.includes('Suggested by Ceempod') && tagText.includes(reason);
    await tagged.getByRole('button', { name: 'Decline' }).click();
    await founder.waitForFunction(() => document.body.textContent?.includes('No requests waiting'), null, { timeout: 20000 });
    await outsider.goto(SITE + '/pods', { waitUntil: 'networkidle' });
    const notAgain = (await outsider.locator('[data-suggestion]', { hasText: SPOD }).count()) === 0;
    stage = 'put everything back';
    await outsider.goto(SITE + '/settings/privacy', { waitUntil: 'networkidle' });
    await outsider.locator('[data-matching-consent]').getByRole('button', { name: 'Turn off Pod suggestions' }).click();
    await outsider.waitForFunction(() => document.querySelector('[data-matching-consent]')?.textContent?.includes('Saved. Pod suggestions are off.'), null, { timeout: 20000 });
    await outsider.getByLabel('Who can see your skills, learning and interests?').selectOption('only_me');
    await outsider.waitForFunction(() => document.body.textContent?.includes('is now visible to: Only me'), null, { timeout: 20000 });
    await founder.goto(SITE + sPath, { waitUntil: 'networkidle' });
    await founder.click('button:has-text("Close this Pod")');
    await founder.waitForSelector('dialog[open]', { timeout: 5000 });
    await Promise.all([founder.waitForURL((u) => u.pathname === '/pods', { timeout: 20000 }), founder.click('dialog[open] button:has-text("Close this Pod")')]);
    return [beforeSharing && shown && noRanks && axe.length === 0 && notMember && founderSees && notAgain,
      `no suggestions before sharing: ${beforeSharing}; suggested with reason: ${shown}; no ranks or names: ${noRanks}; axe serious: ${axe.length}; ` +
      `asking did not make a member: ${notMember}; Founder sees tag and same reason: ${founderSees}; not suggested after decline: ${notAgain}`];
  }, outsider);

  // PD-9 (R-26b): a Pod whose Founder left (local TEST lead fixture). A member asks the Guild for a lead; the proposed
  // member accepts and becomes interim lead (never Founder); the other member sees it. The conversation with the departed
  // Founder shows "A former member", is read-only, and can be deleted by the member who stayed.
  // Clean-up for PD-9 (also after a failure): the fixture made halima and outsider Pod-mates, which later suites (Messaging)
  // must not see. outsider leaves; halima, then alone, closes the Pod (as interim lead) or simply leaves.
  async function leaveLeadPod(path) {
    for (const [page, closeIfAlone] of [[outsider, false], [joiner, true]]) {
      try {
        await page.goto(SITE + path, { waitUntil: 'networkidle' });
        const label = closeIfAlone && (await page.locator('button:has-text("Close this Pod")').count()) ? 'Close this Pod' : 'Leave this Pod';
        if (!(await page.locator(`button:has-text("${label}")`).count())) continue;
        await page.click(`button:has-text("${label}")`);
        await page.waitForSelector('dialog[open]', { timeout: 5000 });
        await Promise.all([page.waitForURL((u) => u.pathname === '/pods', { timeout: 20000 }), page.click(`dialog[open] button:has-text("${label}")`)]);
      } catch { /* best effort */ }
    }
  }
  let lPathForCleanup = '';
  try {
  await check('PD-9', 'No lead: ask the Guild; the proposed member accepts as interim lead; a conversation with a member who left', async () => {
    const LPOD = 'Lead test Pod';
    stage = 'outsider opens the Pod without a lead';
    await outsider.goto(SITE + '/pods', { waitUntil: 'networkidle' });
    await Promise.all([outsider.waitForURL((u) => /^\/pods\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 20000 }), outsider.click(`a:has-text("${LPOD}")`)]);
    const lPath = new URL(outsider.url()).pathname;
    lPathForCleanup = lPath;
    const noLead = (await outsider.locator('[data-no-lead]').count()) === 1;
    await outsider.getByRole('button', { name: 'Ask the Guild for an interim lead' }).click();
    await outsider.waitForFunction(() => document.querySelector('[data-no-lead]')?.textContent?.includes('You asked the Guild for an interim lead'), null, { timeout: 20000 });
    const axe = await axeSerious(outsider);
    stage = 'outsider: the conversation with the departed Founder';
    await outsider.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
    await Promise.all([outsider.waitForURL((u) => /^\/inbox\/[0-9a-f-]{36}/.test(u.pathname), { timeout: 20000 }), outsider.click('a:has-text("A former member")')]);
    const convText = ((await outsider.textContent('main')) ?? '').replace(/\s+/g, ' ');
    const placeholder = convText.includes('This member has left Ceempod.') && !(await outsider.$('[data-composer]')) &&
      convText.includes('Thanks, see you in the Pod') && !convText.includes('Hello from the departing Founder');
    const convAxe = await axeSerious(outsider);
    stage = 'halima accepts the proposal';
    await joiner.goto(SITE + '/pods', { waitUntil: 'networkidle' });
    const proposal = joiner.locator('[data-lead-proposal]', { hasText: LPOD });
    const sawProposal = (await proposal.count()) === 1 && ((await proposal.textContent()) ?? '').includes('You do not become its Founder');
    await proposal.getByRole('button', { name: 'Accept' }).click();
    // The page refreshes after accepting, and the answered proposal leaves the list.
    await joiner.waitForFunction((n) => ![...document.querySelectorAll('[data-lead-proposal]')].some((c) => c.textContent.includes(n)), LPOD, { timeout: 20000 });
    await joiner.goto(SITE + lPath, { waitUntil: 'networkidle' });
    const leadRows = await joiner.locator('[data-pod-members] li').allTextContents();
    const isLead = leadRows.some((r) => r.includes('(you)') && r.includes('Interim lead')) && !leadRows.some((r) => r.includes('Founder'));
    const canStepDown = (await joiner.locator('[data-step-down]').count()) === 1 && (await joiner.locator('[data-no-lead]').count()) === 0;
    stage = 'outsider sees the interim lead and a Pod update';
    await outsider.goto(SITE + lPath, { waitUntil: 'networkidle' });
    const seen = (await outsider.locator('[data-no-lead]').count()) === 0 &&
      (await outsider.locator('[data-pod-members] li').allTextContents()).some((r) => r.includes('Interim lead'));
    await outsider.goto(SITE + '/pods', { waitUntil: 'networkidle' });
    const update = ((await outsider.locator('[data-pod-updates]').textContent()) ?? '').includes(`${LPOD} has an interim lead.`);
    stage = 'outsider deletes the conversation';
    await outsider.goto(SITE + '/inbox', { waitUntil: 'networkidle' });
    await outsider.click('a:has-text("A former member")');
    await outsider.waitForSelector('[data-delete-departed]', { timeout: 20000 });
    await outsider.locator('[data-delete-departed]').getByRole('button', { name: 'Delete conversation' }).click();
    await outsider.waitForSelector('dialog[open]', { timeout: 5000 });
    await Promise.all([outsider.waitForURL((u) => u.pathname === '/inbox', { timeout: 20000 }), outsider.click('dialog[open] button:has-text("Delete conversation")')]);
    const gone = !((await outsider.textContent('main')) ?? '').includes('A former member');
    await leaveLeadPod(lPath);
    return [noLead && axe.length === 0 && placeholder && convAxe.length === 0 && sawProposal && isLead && canStepDown && seen && update && gone,
      `no-lead panel: ${noLead}; axe: ${axe.length}; placeholder read-only, only own message: ${placeholder}; conversation axe: ${convAxe.length}; ` +
      `proposal seen: ${sawProposal}; interim lead (never Founder): ${isLead}; step-down offered: ${canStepDown}; others see it: ${seen}; Pod update: ${update}; deleted: ${gone}`];
  }, outsider);
  } finally {
    if (lPathForCleanup) await leaveLeadPod(lPathForCleanup);
  }
} finally {
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'pods-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nPods real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures || results.length === 0 ? 1 : 0;
