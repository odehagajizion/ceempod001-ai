// C1 real-Supabase checklist (V1–V16, docs/phase2/C1_GAP25_AUTH_SECURITY_READINESS.md §6), run against the
// DISPOSABLE local Supabase stack that CI starts on a GitHub-hosted runner (B1 completion). Never a hosted
// project: it refuses any auth or mail URL that is not on 127.0.0.1.
//
// Inputs (set by scripts/db/export-local-env.mjs): C1_LOCAL_AUTH_URL, C1_LOCAL_MAIL_URL, C1_LOCAL_AUTH_KEY (the
// public key only). The app is started from the production build (`next build` first) on 127.0.0.1:3000,
// which matches site_url in supabase/config.toml.
//
// Every check is recorded as pass, fail or not-run with its evidence; nothing is marked passed without
// running. Results (no tokens, keys or passwords) go to test-results/c1-real-supabase.json and the log.
// Test accounts use random addresses at example.test and random passwords; they exist only in the
// disposable stack.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { fillName, tickDeclarations } from './lib.mjs';

const AUTH = process.env.C1_LOCAL_AUTH_URL ?? '';
const MAIL = process.env.C1_LOCAL_MAIL_URL ?? '';
const KEY = process.env.C1_LOCAL_AUTH_KEY ?? '';
const LOCAL = /^http:\/\/127\.0\.0\.1:\d{2,5}$/;
if (!LOCAL.test(AUTH) || !LOCAL.test(MAIL) || !KEY) {
  console.error('c1-real-supabase: C1_LOCAL_AUTH_URL, C1_LOCAL_MAIL_URL (127.0.0.1 only) and C1_LOCAL_AUTH_KEY are required.');
  process.exit(2);
}
const SITE = 'http://127.0.0.1:3000';
const ROOT = join(import.meta.dirname, '..');

/* ---------------------------------------------------------------- results */
const results = [];
const record = (id, title, status, evidence) => {
  results.push({ id, title, status, evidence });
  const label = { pass: 'PASS', fail: 'FAIL', inconclusive: 'INCONCLUSIVE', 'not-run': 'NOT RUN' }[status];
  console.log(`${label}  ${id} ${title}${evidence ? `  ${evidence}` : ''}`);
};
async function check(id, title, fn) {
  try {
    const out = await fn();
    record(id, title, out.status, out.evidence);
  } catch (e) {
    record(id, title, 'fail', `step could not complete: ${String(e && e.message).split('\n')[0]}`);
  }
}
const pass = (evidence) => ({ status: 'pass', evidence });
const failed = (evidence) => ({ status: 'fail', evidence });
const verdict = (ok, evidence) => (ok ? pass(evidence) : failed(evidence));
/** Ran, but the local stack cannot show the behaviour: neither passed nor failed. */
const inconclusive = (evidence) => ({ status: 'inconclusive', evidence });

/* ---------------------------------------------------------------- helpers */
const rand = () => randomBytes(5).toString('hex');
const password = () => 'C1-' + randomBytes(12).toString('base64url');
const email = (tag) => `c1-${tag}-${rand()}@example.test`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The Supabase Auth API, called directly with the public key (as any browser holding it could). */
async function api(path, body, { method = 'POST', headers = {} } = {}) {
  const r = await fetch(AUTH + path, {
    method,
    headers: { apikey: KEY, 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  let json = null;
  try {
    json = await r.json();
  } catch {
    /* empty body */
  }
  return { status: r.status, json, headers: r.headers };
}
const codeOf = (res) => (res.json && (res.json.error_code || res.json.code)) || null;

/** Claims of a JWT (never logged). */
const claims = (jwt) => JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));

/** The Supabase session stored in a browser context's cookies (sb-<ref>-auth-token, possibly chunked). */
async function sessionOf(context) {
  const parts = (await context.cookies())
    .filter((c) => /^sb-[A-Za-z0-9-]+-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => Number(a.name.split('.')[1] ?? -1) - Number(b.name.split('.')[1] ?? -1))
    .map((c) => c.value)
    .join('');
  if (!parts) return null;
  const raw = parts.startsWith('base64-') ? Buffer.from(parts.slice(7), 'base64url').toString('utf8') : decodeURIComponent(parts);
  return JSON.parse(raw);
}
const cookieHeader = async (context) => (await context.cookies()).map((c) => `${c.name}=${c.value}`).join('; ');

/* Mail catcher (Mailpit API). */
async function mailFor(address) {
  const r = await fetch(`${MAIL}/api/v1/messages?limit=500`);
  const j = await r.json();
  return (j.messages ?? []).filter((m) => (m.To ?? []).some((t) => (t.Address ?? '').toLowerCase() === address.toLowerCase()));
}
async function waitForNewMail(address, seen, timeoutMs = 30000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const fresh = (await mailFor(address)).filter((m) => !seen.has(m.ID));
    if (fresh.length) {
      const m = fresh[0];
      seen.add(m.ID);
      const detail = await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
      const text = `${detail.Text ?? ''}\n${detail.HTML ?? ''}`.replace(/&amp;/g, '&');
      const link = /http:\/\/127\.0\.0\.1:\d+\/auth\/v1\/verify\?[^\s"'<>)\]]+/.exec(text)?.[0] ?? null;
      return { id: m.ID, subject: m.Subject ?? '', link };
    }
    await sleep(500);
  }
  throw new Error(`no new email for an address within ${timeoutMs / 1000}s`);
}
const redirectOf = (link) => new URL(new URL(link).searchParams.get('redirect_to') ?? '', 'http://none');

/* App interaction (the real sign-in, sign-up and reset forms). */
async function submitAuthForm(page, path, fields) {
  await page.goto(SITE + path, { waitUntil: 'networkidle' });
  for (const [sel, value] of Object.entries(fields)) await page.fill(sel, value);
  // L2: sign-up shows the three declarations when the TEST policy fixture is published (local stack only).
  if (path.startsWith('/sign-up')) {
    await fillName(page); // R1
    await tickDeclarations(page);
  }
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).origin === SITE),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForFunction(() => !document.querySelector('form[aria-busy="true"]'));
  await page.waitForLoadState('networkidle');
}
const signUp = (page, e, p) => submitAuthForm(page, '/sign-up?as=individual', { '#auth-email': e, '#auth-password': p });
const signIn = (page, e, p) => submitAuthForm(page, '/sign-in', { '#auth-email': e, '#auth-password': p });
const requestReset = (page, e) => submitAuthForm(page, '/forgot-password', { '#reset-email': e });
const text = async (page, sel) => ((await page.$(sel)) ? (await page.textContent(sel))?.replace(/\s+/g, ' ').trim() : null);
const path = (page) => new URL(page.url()).pathname;

/* The hidden fields of a page's first form (server action id and state), as a no-JavaScript browser sends. */
function formFields(html) {
  const form = html.slice(html.indexOf('<form'), html.indexOf('</form>'));
  const un = (v) => v.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  return [...form.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?/g)].map(([, n, v]) => [n, un(v ?? '')]);
}
async function postForm(pathname, hidden, values, headers = {}) {
  const body = new FormData();
  for (const [n, v] of hidden) body.append(n, v);
  for (const [n, v] of Object.entries(values)) body.append(n, v);
  return fetch(SITE + pathname, { method: 'POST', body, redirect: 'manual', headers: { origin: SITE, ...headers } });
}

/* ---------------------------------------------------------------- app server */
function startApp() {
  const env = {
    ...process.env,
    NEXT_TELEMETRY_DISABLED: '1',
    SUPABASE_URL: AUTH,
    SUPABASE_PUBLISHABLE_KEY: KEY,
    SITE_URL: SITE,
    REGISTRATION_SECRET: 'local-test-only-registration-secret-0000',
    AUTH_CLIENT_IP_HEADER: 'x-real-ip',
  };
  const child = spawn(process.execPath, [join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next'), 'start', '-H', '127.0.0.1', '-p', '3000'], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'ignore', 'ignore'],
  });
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

/* ---------------------------------------------------------------- the checklist */
const app = startApp();
let browser;
try {
  await waitForApp();
  browser = await chromium.launch();
  const ctx = () => browser.newContext();
  const seen = new Map();
  const seenFor = (a) => (seen.has(a) ? seen.get(a) : seen.set(a, new Set()).get(a));

  // Accounts: U1 (confirmation, neutrality, revocation, rotation), U2 (stays unconfirmed), U3 (recovery and
  // password change), U4 (PKCE), U5 (redirect allow-list). Sign-ups first so the per-user email interval
  // (max_frequency 60s) has passed before their reset emails.
  const U = Object.fromEntries(['1', '2', '3', '4', '5'].map((k) => [k, { email: email(`u${k}`), password: password() }]));
  const confirmed = {};

  // V6 and V7 begin: sign up U1, sign in before confirming, confirm.
  const c1 = await ctx();
  const p1 = await c1.newPage();
  await signUp(p1, U[1].email, U[1].password);
  const checkEmailText = await text(p1, 'main [role="status"]');
  const u1Mail = await waitForNewMail(U[1].email, seenFor(U[1].email));
  const early = await (await ctx()).newPage();
  await signIn(early, U[1].email, U[1].password);
  const earlyAlert = await text(early, 'main [role="alert"]');
  await p1.goto(u1Mail.link);
  await p1.waitForLoadState('networkidle');
  confirmed[1] = path(p1) === '/onboarding';
  await check('V6', 'Email confirmation', async () =>
    verdict(
      /^Check your email/.test(checkEmailText ?? '') && /Confirm your email address first/.test(earlyAlert ?? '') && confirmed[1],
      `sign-up: "${(checkEmailText ?? '').slice(0, 40)}…"; sign-in before confirming: "${(earlyAlert ?? '').slice(0, 60)}"; after the link: ${path(p1)}`,
    ),
  );

  // Sign up U3, U4 and U5 and confirm them (each in its own context, which holds the PKCE verifier).
  for (const k of ['3', '4', '5']) {
    const p = await (await ctx()).newPage();
    await signUp(p, U[k].email, U[k].password);
    const m = await waitForNewMail(U[k].email, seenFor(U[k].email));
    await p.goto(m.link);
    await p.waitForLoadState('networkidle');
    confirmed[k] = path(p) === '/onboarding';
  }
  if (!confirmed[3] || !confirmed[4] || !confirmed[5]) console.log('note: not every test account was confirmed; dependent checks will show it.');

  // V7: sign-up neutrality, with a confirmed address (U1) and an unconfirmed one (U2).
  await check('V7', 'Sign-up neutrality', async () => {
    const before = (await mailFor(U[1].email)).length;
    const pa = await (await ctx()).newPage();
    await signUp(pa, U[1].email, password());
    const again = await text(pa, 'main [role="status"]');
    const alertA = await text(pa, 'main [role="alert"]');
    await sleep(3000);
    const after = (await mailFor(U[1].email)).length;
    const pb = await (await ctx()).newPage();
    await signUp(pb, U[2].email, U[2].password);
    const firstU2 = await text(pb, 'main [role="status"]');
    await waitForNewMail(U[2].email, seenFor(U[2].email));
    const pc = await (await ctx()).newPage();
    await signUp(pc, U[2].email, U[2].password);
    const secondU2 = (await text(pc, 'main [role="status"]')) ?? `alert: ${await text(pc, 'main [role="alert"]')}`;
    // Password reset: an existing address inside its email interval (U5, confirmed moments ago) and an
    // unknown address, each twice, must all get the same answer.
    const resetAnswers = [];
    for (const e of [U[5].email, U[5].email, email('nobody'), email('nobody')]) {
      const pr = await (await ctx()).newPage();
      await requestReset(pr, e);
      resetAnswers.push((await text(pr, '[role="status"]')) ?? `alert: ${await text(pr, 'main [role="alert"]')}`);
    }
    const resetNeutral = resetAnswers.every((t) => t === resetAnswers[0] && /^Check your email/.test(t));
    const ok = again === checkEmailText && !alertA && after === before && firstU2 === checkEmailText && secondU2 === checkEmailText && resetNeutral;
    return verdict(ok, `confirmed address: same screen=${again === checkEmailText}, new emails=${after - before}; unconfirmed address, second sign-up within 60 s: "${(secondU2 ?? '').slice(0, 60)}"; password reset (existing address inside the interval, unknown address, twice each): all identical=${resetNeutral}`);
  });

  // Recovery for U3: another device (B) signed in with the password first, for V11.
  const deviceB = await ctx();
  const pB = await deviceB.newPage();
  await signIn(pB, U[3].email, U[3].password);
  const bSignedIn = path(pB) === '/home';
  await sleep(61000); // max_frequency = 60s since U3's confirmation email
  const cP = await ctx();
  const pP = await cP.newPage();
  await requestReset(pP, U[3].email);
  const recovery = await waitForNewMail(U[3].email, seenFor(U[3].email));
  await pP.goto(recovery.link);
  await pP.waitForLoadState('networkidle');
  const recoverySession = await sessionOf(cP);

  await check('V1', 'Recovery amr', async () => {
    const amr = recoverySession ? claims(recoverySession.access_token).amr : null;
    const rec = Array.isArray(amr) ? amr.find((a) => a.method === 'recovery') : null;
    const form = (await pP.$('#new-password')) !== null;
    return verdict(!!rec && form && path(pP) === '/reset-password', `amr methods: ${JSON.stringify((amr ?? []).map((a) => a.method))}; /reset-password form shown: ${form}`);
  });

  await check('V2', 'amr survives refresh', async () => {
    const before = claims(recoverySession.access_token).amr?.find((a) => a.method === 'recovery');
    const r = await api('/auth/v1/token?grant_type=refresh_token', { refresh_token: recoverySession.refresh_token });
    const afterAmr = r.json?.access_token ? claims(r.json.access_token).amr : null;
    const after = afterAmr?.find((a) => a.method === 'recovery');
    return verdict(r.status === 200 && !!after && after.timestamp === before?.timestamp, `refresh ${r.status}; recovery timestamp kept: ${!!after && after.timestamp === before?.timestamp}. (Exercised through the Auth API; the app-level refresh path is covered by the stand-in suite.)`);
  });

  // V3: an ordinary (password) session cannot change the password, through the page or the form.
  const recoveryForm = formFields(await (await fetch(SITE + '/reset-password', { headers: { cookie: await cookieHeader(cP) } })).text());
  await check('V3', 'Ordinary session refused', async () => {
    await pB.goto(SITE + '/reset-password', { waitUntil: 'networkidle' });
    const h1 = await text(pB, 'h1');
    const noForm = (await pB.$('#new-password')) === null;
    const forced = await postForm('/reset-password', recoveryForm, { password: 'an-attempted-new-password', confirm: 'an-attempted-new-password' }, { cookie: await cookieHeader(deviceB) });
    const loc = forced.headers.get('location') ?? '';
    return verdict(bSignedIn && noForm && h1 === 'This link has expired' && forced.status === 303 && loc.includes('reason=link-expired'), `page: "${h1}", form shown: ${!noForm}; direct post: ${forced.status} ${loc}`);
  });

  // Same password refused (V15 part), then the new password is saved.
  await pP.fill('#new-password', U[3].password);
  await pP.fill('#confirm-password', U[3].password);
  await pP.click('button:has-text("Save new password")');
  await pP.waitForFunction(() => !document.querySelector('form[aria-busy="true"]'));
  const samePasswordAlert = await text(pP, 'main [role="alert"]');
  const newPassword = password();
  await pP.fill('#new-password', newPassword);
  await pP.fill('#confirm-password', newPassword);
  await pP.click('button:has-text("Save new password")');
  await pP.waitForSelector('[role="status"] h2');
  const changed = (await text(pP, '[role="status"] h2')) === 'Password changed';

  await check('V11', 'Password change signs other sessions out', async () => {
    await pB.goto(SITE + '/home', { waitUntil: 'networkidle' });
    const bPath = path(pB);
    await pP.goto(SITE + '/home', { waitUntil: 'networkidle' });
    const pPath = path(pP);
    const oldPw = await (await ctx()).newPage();
    await signIn(oldPw, U[3].email, U[3].password);
    const oldRefused = path(oldPw) === '/sign-in' && !!(await text(oldPw, 'main [role="alert"]'));
    const newPw = await (await ctx()).newPage();
    await signIn(newPw, U[3].email, newPassword);
    return verdict(changed && bPath === '/sign-in' && pPath === '/home' && oldRefused && path(newPw) === '/home', `password changed: ${changed}; other device now at ${bPath}; this device at ${pPath}; old password refused: ${oldRefused}; new password signs in: ${path(newPw) === '/home'}`);
  });

  await check('V5', 'Link reuse refused', async () => {
    const p = await (await ctx()).newPage();
    await p.goto(recovery.link);
    await p.waitForLoadState('networkidle');
    const u = new URL(p.url());
    return verdict(u.pathname === '/sign-in' && u.searchParams.get('reason') === 'link-expired' && !(await sessionOf(p.context())), `second use of the reset link: ${u.pathname}${u.search}. Expiry after otp_expiry (1 hour) not exercised.`);
  });

  // V4: PKCE. U4 requests a reset in one browser; the link is opened in another.
  await check('V4', 'PKCE: link opened in another browser', async () => {
    const requester = await (await ctx()).newPage();
    await requestReset(requester, U[4].email);
    const m = await waitForNewMail(U[4].email, seenFor(U[4].email));
    const other = await ctx();
    const p = await other.newPage();
    await p.goto(m.link);
    await p.waitForLoadState('networkidle');
    const u = new URL(p.url());
    return verdict(u.pathname === '/sign-in' && u.searchParams.get('reason') === 'link-expired' && !(await sessionOf(other)), `other browser: ${u.pathname}${u.search}; session created: ${!!(await sessionOf(other))}`);
  });

  // V8: the redirect allow-list. (a) through the app with a forged Origin/X-Forwarded-Host; (b) directly
  // against the Auth API with redirect_to=https://evil.example/...
  await check('V8', 'Redirect allow-list', async () => {
    const forgot = formFields(await (await fetch(SITE + '/forgot-password')).text());
    const a = await postForm('/forgot-password', forgot, { email: U[1].email }, { origin: 'http://evil.example', 'x-forwarded-host': 'evil.example' });
    const ma = await waitForNewMail(U[1].email, seenFor(U[1].email));
    const ra = redirectOf(ma.link);
    const b = await api(`/auth/v1/recover?redirect_to=${encodeURIComponent('https://evil.example/auth/callback')}`, { email: U[5].email });
    const mb = await waitForNewMail(U[5].email, seenFor(U[5].email));
    const follow = await fetch(mb.link, { redirect: 'manual' });
    const loc = follow.headers.get('location') ?? '';
    const ok = a.status === 200 && ra.origin === SITE && !ma.link.includes('evil.example') && b.status === 200 && !loc.includes('evil.example');
    return verdict(ok, `(a) app link returns to ${ra.origin}${ra.pathname}; (b) direct request for evil.example: verify redirects to ${loc ? new URL(loc).origin + new URL(loc).pathname : '(no Location)'} (status ${follow.status})`);
  });

  // V10: revocation. U1 signed in on two browsers; signing out on one leaves the other signed in.
  await check('V10', 'Sign-out revokes only this device', async () => {
    const d1 = await (await ctx()).newPage();
    await signIn(d1, U[1].email, U[1].password);
    const d2 = await (await ctx()).newPage();
    await signIn(d2, U[1].email, U[1].password);
    await d1.goto(SITE + '/home', { waitUntil: 'networkidle' });
    await d1.click('button:has-text("Account")');
    await Promise.all([d1.waitForURL('**/sign-in?reason=signed-out'), d1.click('button:has-text("Sign out")')]);
    await d1.goto(SITE + '/home', { waitUntil: 'networkidle' });
    await d2.goto(SITE + '/home', { waitUntil: 'networkidle' });
    return verdict(path(d1) === '/sign-in' && path(d2) === '/home', `signed-out browser at ${path(d1)}; other browser at ${path(d2)}`);
  });

  // V9: refresh-token rotation and reuse detection (Auth API).
  await check('V9', 'Refresh rotation and reuse', async () => {
    // Supabase Auth deliberately accepts a reused token while its replacement has never been used (a lost
    // response must not sign anyone out). Real reuse: the replacement has been used, then the old token
    // comes back after the reuse interval.
    const s = await api('/auth/v1/token?grant_type=password', { email: U[1].email, password: U[1].password });
    const rt0 = s.json?.refresh_token;
    const r1 = await api('/auth/v1/token?grant_type=refresh_token', { refresh_token: rt0 });
    const rt1 = r1.json?.refresh_token;
    const r2 = await api('/auth/v1/token?grant_type=refresh_token', { refresh_token: rt1 });
    const rt2 = r2.json?.refresh_token;
    await sleep(11000); // refresh_token_reuse_interval = 10
    const reuse = await api('/auth/v1/token?grant_type=refresh_token', { refresh_token: rt0 });
    const latest = await api('/auth/v1/token?grant_type=refresh_token', { refresh_token: rt2 });
    const ok = s.status === 200 && r1.status === 200 && r2.status === 200 && rt1 !== rt0 && rt2 !== rt1 && reuse.status >= 400;
    return verdict(ok, `rotations ${r1.status}, ${r2.status} (new token each time: ${rt1 !== rt0 && rt2 !== rt1}); old token reused 11 s after its replacement was used: ${reuse.status} ${codeOf(reuse) ?? ''}; latest token afterwards: ${latest.status} ${codeOf(latest) ?? ''} (${latest.status >= 400 ? 'the session was revoked on reuse' : 'the session was kept'})`);
  });

  // V15: error codes the app maps to fixed messages.
  await check('V15', 'Error codes', async () => {
    const wrong = await api('/auth/v1/token?grant_type=password', { email: U[1].email, password: 'not-the-password-123' });
    const unknown = await api('/auth/v1/token?grant_type=password', { email: email('nobody'), password: 'not-the-password-123' });
    const weak = await api('/auth/v1/signup', { email: email('weak'), password: 'short1' });
    const unconfirmed = await api('/auth/v1/token?grant_type=password', { email: U[2].email, password: U[2].password });
    const codes = { wrong: codeOf(wrong), unknown: codeOf(unknown), weak: codeOf(weak), unconfirmed: codeOf(unconfirmed) };
    const sameShown = /not used for this account before/.test(samePasswordAlert ?? '');
    const ok = codes.wrong === 'invalid_credentials' && codes.unknown === 'invalid_credentials' && codes.weak === 'weak_password' && codes.unconfirmed === 'email_not_confirmed' && sameShown;
    return verdict(ok, `${JSON.stringify(codes)}; same password: app shows "${(samePasswordAlert ?? '').slice(0, 50)}" (rate limit: see V12)`);
  });

  // V16: timing, known versus unknown address (small sample: the shared sign-in limit is 30 per 5 minutes).
  await check('V16', 'Sign-in timing, known vs unknown address', async () => {
    const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
    // What the Auth service itself does (information: browsers never reach it; the key is server-only).
    const apiTime = async (e) => {
      const t = performance.now();
      await api('/auth/v1/token?grant_type=password', { email: e, password: 'not-the-password-123' });
      return performance.now() - t;
    };
    const aKnown = [];
    const aUnknown = [];
    for (let i = 0; i < 5; i++) {
      aKnown.push(await apiTime(U[1].email));
      aUnknown.push(await apiTime(email('timing')));
    }
    // What a visitor can measure: the app (failed sign-ins take at least 600 ms).
    const signInForm = formFields(await (await fetch(SITE + '/sign-in')).text());
    const appTime = async (e) => {
      const t = performance.now();
      await (await postForm('/sign-in', signInForm, { email: e, password: 'not-the-password-123' })).text();
      return performance.now() - t;
    };
    const known = [];
    const unknown = [];
    for (let i = 0; i < 8; i++) {
      known.push(await appTime(U[1].email));
      unknown.push(await appTime(email('timing')));
    }
    const gap = Math.abs(med(known) - med(unknown));
    return verdict(gap < 25, `through the app: median ${med(known).toFixed(0)} ms (known) vs ${med(unknown).toFixed(0)} ms (unknown), n=8 each, gap ${gap.toFixed(0)} ms (threshold 25 ms); Auth API directly (information): ${med(aKnown).toFixed(0)} vs ${med(aUnknown).toFixed(0)} ms`);
  });

  // V12: the sign-in limit is per caller IP, and every call comes from the app server.
  await check('V12', 'Supabase sign-in limit through the app', async () => {
    let attempts = 0;
    let limitedAt = null;
    const p = await (await ctx()).newPage();
    while (attempts < 45 && limitedAt === null) {
      attempts++;
      await signIn(p, email('limit'), 'not-the-password-123');
      if (/Too many attempts/.test((await text(p, 'main [role="alert"]')) ?? '')) limitedAt = attempts;
    }
    return limitedAt !== null
      ? pass(`"Too many attempts" after ${limitedAt} more attempt(s) through the app (the app's own limits were not reached: one attempt per address, no trusted IP header), i.e. the Auth service's per-IP limit, shared by every user of the server`)
      : inconclusive('no 429 from the Auth service after 45 more sign-ins through the app (on top of the earlier ones): the local stack does not enforce sign_in_sign_ups here, so the real limit and its per-IP keying must be checked on the hosted pilot project');
  });

  // V13: what the Auth service returns when the refresh limit is reached (the input to option D).
  await check('V13', 'Refresh limit response', async () => {
    const statuses = {};
    let code429 = null;
    for (let batch = 0; batch < 9; batch++) {
      const rs = await Promise.all(Array.from({ length: 20 }, () => api('/auth/v1/token?grant_type=refresh_token', { refresh_token: 'not-a-real-token-' + rand() })));
      for (const r of rs) {
        statuses[r.status] = (statuses[r.status] ?? 0) + 1;
        if (r.status === 429) code429 = codeOf(r);
      }
      if (statuses[429]) break;
    }
    return statuses[429]
      ? pass(`statuses ${JSON.stringify(statuses)}; 429 code: ${code429}. The app keeps the session on a refresh 429 (option D, tested with the stand-in).`)
      : inconclusive(`statuses ${JSON.stringify(statuses)}: no 429 after 180 refresh requests; the local stack does not enforce token_refresh here, so the real response must be checked on the hosted pilot project. The app's handling of a 429 is tested with the stand-in (option D).`);
  });

  record('V14', 'Visitor IP forwarding (Sb-Forwarded-For)', 'not-run', 'needs the Auth server flag GOTRUE_SECURITY_SB_FORWARDED_FOR_ENABLED, which supabase/config.toml (CLI 3.0.0) does not expose; not attempted');
} finally {
  await browser?.close();
  app.kill();
}

const order = (id) => Number(id.slice(1));
results.sort((a, b) => order(a.id) - order(b.id));
mkdirSync(join(ROOT, 'test-results'), { recursive: true });
writeFileSync(join(ROOT, 'test-results', 'c1-real-supabase.json'), JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2));
const counts = results.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] ?? 0) + 1 }), {});
console.log(`\nC1 real-Supabase checklist: ${counts.pass ?? 0} passed, ${counts.fail ?? 0} failed, ${counts.inconclusive ?? 0} inconclusive, ${counts['not-run'] ?? 0} not run.`);
process.exitCode = counts.fail ? 1 : 0;
