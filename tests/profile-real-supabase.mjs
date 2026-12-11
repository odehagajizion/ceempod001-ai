// C3 profile and privacy browser checks (C3 spec v1 §5) against the DISPOSABLE local Supabase stack in CI,
// through the real app (production build) and the real local API and Auth service. Never a hosted project:
// refuses any non-127.0.0.1 URL.
//
// Inputs (scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_AUTH_KEY (public key only).
// Fixture account: nwosu.guild (06). Its onboarding is finished first through the C2 functions if needed, so
// this does not depend on other checks. It is left with everything private. Results go to
// test-results/profile-real-supabase.json. No password or token is logged.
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
  console.error('profile-real-supabase: C1_LOCAL_AUTH_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');
const EMAIL = 'nwosu.guild@example.test';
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

/** Adds visibility changes through the API (no app throttle), so the access log has more than one page. */
async function addLogEntries(pairs) {
  const c = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email: EMAIL, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('fixture sign-in failed');
  for (let i = 0; i < pairs; i++) {
    const a = await c.rpc('set_profile_visibility', { p_field: 'availability', p_audience: 'my_pods' });
    const b = await c.rpc('set_profile_visibility', { p_field: 'availability', p_audience: 'only_me' });
    if (a.error || b.error) throw new Error('could not add log entries');
  }
  await c.auth.signOut({ scope: 'local' }); // this client only: the browser session stays signed in
}

/** Finishes the fixture's onboarding through the C2 functions when needed (real session, public key). */
async function ensureOnboarded() {
  const c = createClient(AUTH, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const s = await c.auth.signInWithPassword({ email: EMAIL, password: LOCAL_ONLY_FIXTURE_PASSWORD });
  if (s.error) throw new Error('fixture sign-in failed');
  const m = await c.from('members').select('onboarding_completed_at').single();
  if (!m.data?.onboarding_completed_at) {
    const a = await c.rpc('save_onboarding_step', { p_step: 1, p_answers: { display_name: 'Nwosu', country: 'NG', city: 'Enugu' } });
    const b = await c.rpc('complete_onboarding', { p_conduct_version: 'draft-1', p_time_zone: 'Africa/Lagos' });
    if (a.error || b.error) throw new Error('fixture onboarding failed');
  }
  await c.auth.signOut({ scope: 'local' }); // this client only: the browser session stays signed in
}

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

  // PR-1: the profile comes from the account; editing saves and says what changed.
  await check('PR-1', 'Profile: loaded from the account; Edit, Save shows "Saved" with the changed fields', async () => {
    stage = 'open profile';
    await page.goto(SITE + '/profile', { waitUntil: 'networkidle' });
    const h1 = ((await page.textContent('h1')) ?? '').trim();
    const conduct = ((await page.textContent('[data-conduct]').catch(() => '')) ?? '').includes('Code of conduct accepted (draft-1)');
    const axe = await axeSerious(page);
    stage = 'edit';
    await page.click('button:has-text("Edit profile")');
    await page.getByLabel('About (optional)').fill('Organising study groups.');
    await page.getByLabel('Link 1').fill('https://example.com/nwosu');
    await page.click('button:has-text("Save profile")');
    const saved = await savedText(page);
    return [h1.length > 0 && conduct && axe.length === 0 && /Saved\. Changed: .*about.*links|Saved\. Changed: .*links.*about/.test(saved),
      `h1 "${h1}"; conduct line: ${conduct}; axe serious: ${axe.length}; "${saved}"`];
  }, page);

  // PR-2: widening asks first (Cancel keeps Only me, with Cancel focused); confirming shows the SC-09 message.
  await check('PR-2', 'Privacy: widening asks first (Cancel focused and keeps Only me); confirm saves with the SC-09 message', async () => {
    stage = 'open privacy';
    await page.goto(SITE + '/settings/privacy', { waitUntil: 'networkidle' });
    const allPrivate = (await page.textContent('main'))?.includes('Everything is private');
    const axe = await axeSerious(page);
    stage = 'widen, cancel';
    await selectFor(page, 'Name').selectOption('all_members');
    await page.waitForSelector('dialog[open]', { timeout: 5000 });
    const dialog = ((await page.textContent('dialog[open]')) ?? '').includes('Anyone with a Ceempod account');
    const cancelFocused = await page.evaluate(() => document.activeElement?.hasAttribute('data-cancel') ?? false);
    await page.click('dialog[open] button:has-text("Cancel")');
    const kept = (await chipOf(page, 'name')) === 'Only me';
    stage = 'widen, confirm';
    await selectFor(page, 'Name').selectOption('all_members');
    await page.waitForSelector('dialog[open]', { timeout: 5000 });
    await page.click('dialog[open] button:has-text("Share with all members")');
    await waitChip(page, 'name', 'All members');
    const saved = await savedText(page);
    return [allPrivate && axe.length === 0 && dialog && cancelFocused && kept && saved.startsWith('Saved. Name is now visible to: All members.'),
      `starts private: ${allPrivate}; axe serious: ${axe.length}; dialog says who: ${dialog}; Cancel focused: ${cancelFocused}; Cancel kept Only me: ${kept}; "${saved}"`];
  }, page);

  // PR-3: narrowing applies at once, without asking.
  await check('PR-3', 'Privacy: narrowing applies at once, with no dialog', async () => {
    await selectFor(page, 'Name').selectOption('only_me');
    const dialog = await page.waitForSelector('dialog[open]', { timeout: 1500 }).then(() => true, () => false);
    await waitChip(page, 'name', 'Only me');
    const saved = await savedText(page);
    return [!dialog && saved.startsWith('Saved. Name is now visible to: Only me.'), `dialog shown: ${dialog}; "${saved}"`];
  }, page);

  // PR-4: the preview uses the database rule: only shared rows; a private name shows as "A Ceempod member".
  await check('PR-4', 'Preview as a signed-in member: only the shared row; a private name is "A Ceempod member"', async () => {
    stage = 'share About';
    await selectFor(page, 'About').selectOption('all_members');
    await page.waitForSelector('dialog[open]', { timeout: 5000 });
    await page.click('dialog[open] button:has-text("Share with all members")');
    await waitChip(page, 'about', 'All members');
    stage = 'preview';
    await page.goto(SITE + '/profile', { waitUntil: 'networkidle' });
    const label = ((await page.textContent('[data-preview-label]')) ?? '').trim();
    const rows = await page.$$eval('[data-preview] [data-row]', (els) => els.map((e) => e.getAttribute('data-row')));
    return [label === 'A Ceempod member' && JSON.stringify(rows) === '["about"]', `label "${label}"; rows ${JSON.stringify(rows)}`];
  }, page);

  // PR-5: recent changes are listed; "Make everything private" applies at once.
  await check('PR-5', 'Recent changes listed; Make everything private applies at once', async () => {
    await page.goto(SITE + '/settings/privacy', { waitUntil: 'networkidle' });
    const history = ((await page.textContent('section[aria-labelledby="privacy-history"]')) ?? '').includes('About: Only me to All members');
    await page.click('button:has-text("Make everything private")');
    await waitChip(page, 'about', 'Only me');
    const saved = await savedText(page);
    const allPrivate = ((await page.textContent('main')) ?? '').includes('Everything is private');
    return [history && allPrivate && saved.includes('Every part of your profile is now visible to: Only me'),
      `history lists the change: ${history}; all private: ${allPrivate}; "${saved}"`];
  }, page);

  // PR-6 (C4): the access log lists the member's own changes with details, in their time zone; filters work.
  await check('PR-6', 'Access log: own changes with details, in the member zone; filters narrow the list', async () => {
    stage = 'open log';
    await page.goto(SITE + '/settings/access-log', { waitUntil: 'networkidle' });
    const first = page.locator('[data-access-log] li').first();
    const who = ((await first.locator('[data-who]').textContent()) ?? '').trim();
    const detail = ((await first.locator('[data-detail]').textContent().catch(() => '')) ?? '').trim();
    const when = ((await first.locator('[data-when]').textContent()) ?? '').trim();
    const axe = await axeSerious(page);
    stage = 'filter: your changes';
    await page.click('[data-filter="mine"]');
    await page.waitForURL((u) => u.searchParams.get('filter') === 'mine');
    const actors = await page.$$eval('[data-access-log] li', (ls) => [...new Set(ls.map((l) => l.getAttribute('data-actor')))]);
    stage = 'filter: role changes';
    await page.click('[data-filter="roles"]');
    await page.waitForURL((u) => u.searchParams.get('filter') === 'roles');
    const none = ((await page.textContent('main')) ?? '').includes('Nothing matches this filter yet.');
    return [who === 'You' && /: (Only me|My Pods|All members) to (Only me|My Pods|All members)$/.test(detail) && /WAT|GMT\+1/.test(when) && axe.length === 0 && JSON.stringify(actors) === '["you"]' && none,
      `who "${who}"; detail "${detail}"; when "${when}"; axe serious: ${axe.length}; "Your changes" actors ${JSON.stringify(actors)}; "Role changes" empty: ${none}`];
  }, page);

  // PR-7 (C4): more than 50 entries page with "Show older", without gaps or repeats.
  await check('PR-7', 'Access log paging: Show older continues with no overlap', async () => {
    stage = 'add entries';
    await addLogEntries(26);
    await page.goto(SITE + '/settings/access-log', { waitUntil: 'networkidle' });
    const one = await page.$$eval('[data-access-log] li', (ls) => ls.map((l) => l.id));
    stage = 'show older';
    await page.click('a:has-text("Show older")');
    await page.waitForURL((u) => u.searchParams.has('before'));
    const two = await page.$$eval('[data-access-log] li', (ls) => ls.map((l) => l.id));
    const overlap = two.filter((id) => one.includes(id)).length;
    const back = !!(await page.$('a:has-text("Back to the newest")'));
    return [one.length === 50 && two.length > 0 && overlap === 0 && back,
      `page 1: ${one.length}; page 2: ${two.length}; overlap: ${overlap}; back link: ${back}`];
  }, page);


  // PR-9 (L3a): ask to close the account (wrong password refused; the right one accepted), see it closing everywhere,
  // then cancel within the 14 days. Carrying it out needs a Guild lead with MFA after 14 days: covered by the database tests.
  await check('PR-9', 'Close your account: password checked; closing banner; access log; cancel restores the account', async () => {
    stage = 'close-account page';
    await page.goto(SITE + '/settings/close-account', { waitUntil: 'networkidle' });
    const summary = ((await page.textContent('[data-closure-summary]')) ?? '').replace(/\s+/g, ' ');
    const explains = summary.includes('Kept for other members') && summary.includes('A former member') && summary.includes('14 days');
    const axe = await axeSerious(page);
    const form = page.locator('[data-close-account]');
    stage = 'wrong password';
    await form.getByLabel('Your password').fill('not-the-password-1');
    await form.getByRole('checkbox', { name: /I understand what is erased/ }).check();
    await form.getByRole('button', { name: 'Close my account' }).click();
    await page.click('dialog[open] button:has-text("Close my account")');
    await page.waitForFunction(() => document.querySelector('[data-closure-result]')?.textContent?.includes('That password is not right'), null, { timeout: 20000 });
    stage = 'right password';
    await form.getByLabel('Your password').fill(LOCAL_ONLY_FIXTURE_PASSWORD);
    await form.getByLabel('Anything else you want removed? (optional)').fill('A check-in that mentions me by name.');
    // React clears the form after each submission, so the confirmation is ticked again (as a member would).
    await form.getByRole('checkbox', { name: /I understand what is erased/ }).check();
    await form.getByRole('button', { name: 'Close my account' }).click();
    await page.click('dialog[open] button:has-text("Close my account")');
    // The page switches to its closing view (the date and "Cancel closure"), which is the member's confirmation.
    await page.waitForFunction(() => document.querySelector('[data-closing]')?.textContent?.includes('Your account is closing'), null, { timeout: 20000 });
    await page.goto(SITE + '/home', { waitUntil: 'networkidle' });
    const banner = (await page.locator('[data-closing-banner]').count()) === 1;
    await page.goto(SITE + '/settings/access-log', { waitUntil: 'networkidle' });
    const logged = ((await page.textContent('main')) ?? '').includes('Asked to close your account');
    stage = 'cancel';
    await page.goto(SITE + '/settings/close-account', { waitUntil: 'networkidle' });
    const closing = (await page.locator('[data-closing]').count()) === 1;
    const closingAxe = await axeSerious(page);
    await page.getByRole('button', { name: 'Cancel closure' }).click();
    // Cancelling brings the close-account form back.
    await page.waitForFunction(() => !document.querySelector('[data-closing]') && !!document.querySelector('[data-close-account]'), null, { timeout: 20000 });
    await page.goto(SITE + '/home', { waitUntil: 'networkidle' });
    const bannerGone = (await page.locator('[data-closing-banner]').count()) === 0;
    return [explains && axe.length === 0 && banner && logged && closing && closingAxe.length === 0 && bannerGone,
      `explains: ${explains}; axe: ${axe.length}; banner while closing: ${banner}; access log: ${logged}; closing page: ${closing}; axe (closing): ${closingAxe.length}; banner gone after cancel: ${bannerGone}`];
  }, page);
} finally {
  await browser?.close();
  app.kill();
}

mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'profile-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const failures = results.filter((r) => r.status === 'fail').length;
console.log(`\nProfile real-Supabase checks: ${results.length - failures} passed, ${failures} failed.`);
process.exitCode = failures || results.length === 0 ? 1 : 0;
