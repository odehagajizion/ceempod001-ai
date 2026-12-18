// Batch C1: authentication rules (lib/auth/policy.ts) and auth settings (lib/auth/config.ts).
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { authConfig, databaseBuildProblem, hostedDatabaseAllowed, parseAuthConfig } from '../../lib/auth/config.ts';
import { PILOT_LIMITS, Throttle, accountClientKey, accountKey, clientAddress } from '../../lib/auth/throttle.ts';
import {
  FAILURE_MESSAGES,
  PROTECTED_PREFIXES,
  RECOVERY_WINDOW_SECONDS,
  classifyAuthError,
  isAuthOnlyPath,
  isFreshRecovery,
  isProtectedPath,
  noticeReason,
  safeNext,
  validateCredentials,
  validateNewPassword,
} from '../../lib/auth/policy.ts';

const root = join(import.meta.dirname, '..', '..');

test('safeNext keeps same-site paths and drops everything else', () => {
  assert.equal(safeNext('/pods/abc/project?tab=board'), '/pods/abc/project?tab=board');
  assert.equal(safeNext('/settings/privacy#x'), '/settings/privacy');
  for (const bad of [
    'https://evil.example/',
    '//evil.example/x',
    '/\\evil.example',
    '\\\\evil.example',
    'javascript:alert(1)',
    'evil.example',
    '/x\u0000y',
    '/x\ny',
    '/%5Cevil.example',
    '/%5cevil.example',
    '/x%0Ay',
    '/sign-in',
    '/sign-up',
    '/forgot-password',
    '/auth/callback?code=1',
    '',
    '/' + 'a'.repeat(600),
    undefined,
    null,
    ['/', '/home'],
  ]) {
    assert.equal(safeNext(bad), '/home', String(bad));
  }
  assert.equal(safeNext('https://evil.example', '/onboarding'), '/onboarding');
});

test('every app, account, Guild and onboarding folder is protected', () => {
  const groups = ['(app)', '(onboarding)'];
  for (const g of groups) {
    for (const entry of readdirSync(join(root, 'app', g), { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      assert.ok(isProtectedPath('/' + entry.name), `/${entry.name} (${g}) must need a session`);
      assert.ok(isProtectedPath(`/${entry.name}/deeper/path`), `/${entry.name}/… must need a session`);
    }
  }
  assert.ok(PROTECTED_PREFIXES.includes('/guild') && PROTECTED_PREFIXES.includes('/onboarding'));
});

test('public pages stay public; prefix matching is by whole segment', () => {
  for (const p of ['/', '/sign-in', '/sign-up', '/forgot-password', '/reset-password', '/auth/callback', '/design']) {
    assert.equal(isProtectedPath(p), false, p);
  }
  assert.equal(isProtectedPath('/homework'), false);
  assert.equal(isProtectedPath('/podsx'), false);
  assert.ok(isAuthOnlyPath('/sign-in') && !isAuthOnlyPath('/reset-password') && !isAuthOnlyPath('/sign-in/x'));
});

test('credentials are checked the same way in the browser and on the server', () => {
  assert.deepEqual(Object.keys(validateCredentials('sign-in', '', '')).sort(), ['email', 'password']);
  assert.deepEqual(validateCredentials('sign-in', 'ada@example.com', 'x'), {});
  assert.ok(validateCredentials('sign-up', 'ada@example.com', 'short').password);
  assert.deepEqual(validateCredentials('sign-up', ' ada@example.com ', 'twelve chars!'), {});
  assert.ok(validateCredentials('sign-up', 'ada@example.com', 'é'.repeat(40)).password, 'over 72 bytes is refused, not truncated');
  assert.ok(validateCredentials('sign-in', `${'a'.repeat(250)}@example.com`, 'x').email);
  assert.deepEqual(validateNewPassword('a long password', 'a long password'), {});
  assert.ok(validateNewPassword('a long password', 'a long passwor').confirm);
  assert.ok(validateNewPassword('short', 'short').password);
});

test('auth errors map to fixed, generic messages', () => {
  assert.equal(classifyAuthError({ code: 'invalid_credentials', status: 400 }), 'invalid-credentials');
  assert.equal(classifyAuthError({ code: 'over_request_rate_limit', status: 429 }), 'rate-limited');
  assert.equal(classifyAuthError({ code: 'over_email_send_rate_limit' }), 'rate-limited');
  assert.equal(classifyAuthError({ status: 429 }), 'rate-limited');
  assert.equal(classifyAuthError({ code: 'user_already_exists' }), 'account-exists');
  assert.equal(classifyAuthError({ code: 'email_exists' }), 'account-exists');
  assert.equal(classifyAuthError({ code: 'weak_password' }), 'weak-password');
  assert.equal(classifyAuthError({ code: 'same_password' }), 'same-password');
  assert.equal(classifyAuthError({ code: 'something_new', status: 500 }), 'unavailable');
  assert.equal(classifyAuthError(null), 'unavailable');
  // The sign-in message is identical whether or not the address has an account.
  assert.ok(!/no account|not found|does not exist/i.test(FAILURE_MESSAGES['invalid-credentials']));
});

test('notice reasons accept only fixed codes', () => {
  assert.equal(noticeReason('expired'), 'expired');
  assert.equal(noticeReason('signed-out'), 'signed-out');
  assert.equal(noticeReason('<script>'), null);
  assert.equal(noticeReason(['expired']), null);
});

test('only a fresh reset-link session may change the password', () => {
  const now = 1_800_000_000;
  assert.equal(isFreshRecovery([{ method: 'recovery', timestamp: now - 60 }], now), true);
  assert.equal(isFreshRecovery([{ method: 'password', timestamp: now - 60 }], now), false, 'an ordinary sign-in');
  assert.equal(isFreshRecovery([{ method: 'otp', timestamp: now }], now), false, 'a sign-up confirmation link');
  assert.equal(
    isFreshRecovery([{ method: 'recovery', timestamp: now - RECOVERY_WINDOW_SECONDS - 1 }], now),
    false,
    'too old',
  );
  assert.equal(isFreshRecovery([{ method: 'recovery', timestamp: now + 3600 }], now), false, 'from the future');
  assert.equal(isFreshRecovery([{ method: 'recovery', timestamp: String(now) }], now), false);
  for (const bad of [undefined, null, 'recovery', {}, [null], [{}]]) {
    assert.equal(isFreshRecovery(bad, now), false, String(bad));
  }
});

test('the approved pilot thresholds (GAP-25 report §5)', () => {
  const minutes = (l: { windowMs: number }) => l.windowMs / 60_000;
  const { signInPerAccountClient, signInPerAccount, signInPerClient, emailPerAccount, emailPerClient } = PILOT_LIMITS;
  assert.deepEqual([signInPerAccountClient.max, minutes(signInPerAccountClient)], [10, 15], 'per account and address');
  assert.deepEqual([signInPerAccount.max, minutes(signInPerAccount)], [50, 60], 'per account, all addresses');
  assert.deepEqual([signInPerClient.max, minutes(signInPerClient)], [50, 15], 'per visitor address');
  assert.deepEqual([emailPerAccount.max, minutes(emailPerAccount)], [3, 60], 'emails per address');
  assert.deepEqual([emailPerClient.max, minutes(emailPerClient)], [60, 60], 'emails per visitor address');
  const a = accountKey('ada@example.com');
  assert.notEqual(accountClientKey(a, '203.0.113.7'), accountClientKey(a, '203.0.113.8'), 'separate per address');
  assert.equal(accountClientKey(a, null), accountClientKey(a, null), 'no trusted address: one key per account');
  assert.notEqual(accountClientKey(a, null), accountClientKey(accountKey('grace@example.com'), null));
});

test('reserve() is all-or-nothing and release() gives back only its own attempts (GAP-25 option E)', () => {
  const small = { max: 3, windowMs: 60_000 };
  const t = new Throttle({ ...PILOT_LIMITS, signInPerAccountClient: small, signInPerAccount: { max: 5, windowMs: 60_000 }, signInPerClient: small });
  const a = accountKey('ada@example.com');
  const at = (ip: string | null) =>
    [
      ['signInPerAccountClient', accountClientKey(a, ip)],
      ['signInPerAccount', a],
      ['signInPerClient', ip],
    ] as const;
  // Five back-to-back attempts with nothing released in between (as when they are all still in flight):
  // only the first three get through.
  const got = [1, 2, 3, 4, 5].map((i) => t.reserve(at('203.0.113.1'), 1000 + i));
  assert.deepEqual(got.map((r) => r !== null), [true, true, true, false, false]);
  // A refused attempt counts nothing: the account-wide bucket (max 5) still has room for two more.
  assert.ok(t.reserve(at('203.0.113.2'), 1100) && t.reserve(at('203.0.113.3'), 1101));
  assert.equal(t.reserve(at('203.0.113.4'), 1102), null, 'account-wide limit reached');
  // Releasing one attempt frees exactly one place in each of its buckets.
  t.release(got[0]!);
  assert.equal(t.blocked('signInPerAccount', a, 1200), false);
  assert.equal(t.blocked('signInPerAccountClient', accountClientKey(a, '203.0.113.1'), 1200), false);
  assert.ok(t.reserve(at('203.0.113.1'), 1201), 'the freed place can be used again');
  assert.equal(t.reserve(at('203.0.113.1'), 1202), null);
  // Releasing twice, or an attempt already outside the window, changes nothing else.
  t.release(got[0]!);
  assert.equal(t.reserve(at('203.0.113.1'), 1203), null);
  // Without a trusted address the per-address bucket is skipped; the per-account keys still apply.
  const u = new Throttle({ ...PILOT_LIMITS, signInPerAccountClient: small });
  const b = accountKey('grace@example.com');
  const none = [
    ['signInPerAccountClient', accountClientKey(b, null)],
    ['signInPerAccount', b],
    ['signInPerClient', null],
  ] as const;
  const r = [1, 2, 3, 4].map((i) => u.reserve(none, 2000 + i));
  assert.deepEqual(r.map((x) => x !== null), [true, true, true, false]);
  assert.ok(r[0]!.every((e) => !e.key.startsWith('signInPerClient:')), 'no per-address entry without an address');
});

test('a success clears completed failures but never an attempt still in flight', () => {
  const t = new Throttle({ ...PILOT_LIMITS, signInPerAccountClient: { max: 3, windowMs: 60_000 } });
  const key = accountClientKey(accountKey('ada@example.com'), '203.0.113.1');
  const one = [['signInPerAccountClient', key]] as const;
  const other = [['signInPerAccountClient', accountClientKey(accountKey('grace@example.com'), '203.0.113.1')]] as const;
  // Two completed failures, then a wrong-password attempt W still in flight, and one for another account.
  t.confirm(t.reserve(one, 1000)!);
  t.confirm(t.reserve(one, 1001)!);
  const w = t.reserve(one, 1002)!;
  const elsewhere = t.reserve(other, 1003)!;
  // The limit (3) is now full: two completed failures plus W in flight.
  assert.equal(t.reserve(one, 1004), null);
  // A correct-password attempt succeeds and clears: the two completed failures go, W (in flight) stays.
  t.clear('signInPerAccountClient', key);
  const s = t.reserve(one, 1005)!;
  assert.ok(s, 'room again after the clear');
  const third = t.reserve(one, 1006);
  assert.ok(third, 'W plus two more fit: exactly W survived the clear');
  assert.equal(t.reserve(one, 1007), null, 'W, S and the third fill the limit of 3');
  t.release(s);
  t.release(third!);
  // W comes back as a wrong password: it is confirmed and still counts.
  t.confirm(w);
  assert.ok(t.reserve(one, 1008) && t.reserve(one, 1009), 'two more after W');
  assert.equal(t.reserve(one, 1010), null, 'W still counts once settled');
  // A later clear removes W too now that it is completed; the other account was never touched.
  t.clear('signInPerAccountClient', key);
  assert.ok(t.reserve(one, 1011));
  t.confirm(elsewhere);
  assert.equal(t.blocked('signInPerAccountClient', accountClientKey(accountKey('grace@example.com'), '203.0.113.1'), 1012), false);
});

test('sign-in and email limits: counting', () => {
  const t = new Throttle({ ...PILOT_LIMITS, signInPerAccount: { max: 3, windowMs: 1000 } });
  const a = accountKey(' Ada@Example.com ');
  assert.equal(a, accountKey('ada@example.com'), 'one account, however it is typed');
  for (let i = 0; i < 3; i++) {
    assert.equal(t.blocked('signInPerAccount', a, 100 + i), false);
    t.record('signInPerAccount', a, 100 + i);
  }
  assert.equal(t.blocked('signInPerAccount', a, 200), true, 'blocked after the limit');
  assert.equal(t.blocked('signInPerAccount', accountKey('grace@example.com'), 200), false, 'other accounts unaffected');
  assert.equal(t.blocked('signInPerAccount', a, 1200), false, 'the window passes');
  t.record('signInPerAccount', a, 1300);
  t.clear('signInPerAccount', a);
  assert.equal(t.blocked('signInPerAccount', a, 1301), false, 'cleared');
  t.record('signInPerClient', null);
  assert.equal(t.blocked('signInPerClient', null), false, 'no trusted address: no per-address limit');
  assert.ok(Object.values(PILOT_LIMITS).every((l) => l.max > 0 && l.windowMs >= 60_000));
});

test('the visitor address comes only from the configured header, and must be an IP address', () => {
  const h = (map: Record<string, string>) => (n: string) => map[n] ?? null;
  assert.equal(clientAddress(null, h({ 'x-forwarded-for': '203.0.113.7' })), null, 'no header configured');
  assert.equal(
    clientAddress('x-forwarded-for', h({ 'x-forwarded-for': '198.51.100.1, 203.0.113.7' })),
    '203.0.113.7',
    'the entry the host added (last), not one the client sent (first)',
  );
  assert.equal(clientAddress('x-real-ip', h({ 'x-real-ip': '2001:db8::1' })), '2001:db8::1');
  assert.equal(clientAddress('x-real-ip', h({ 'x-forwarded-for': '203.0.113.7' })), null, 'another header is ignored');
  assert.equal(clientAddress('x-real-ip', h({ 'x-real-ip': 'evil' })), null, 'not an address');
});

test('auth settings: https or loopback http only, a fixed site URL, and never a secret key', () => {
  const key = 'sb_publishable_abcdefgh';
  const site = 'https://app.example.org';
  const cfg = (url: string | undefined, k: string | undefined, s: string | undefined = site) =>
    parseAuthConfig(url, k, s);
  assert.deepEqual(cfg('http://127.0.0.1:54321', key), { url: 'http://127.0.0.1:54321', key, siteUrl: site });
  assert.deepEqual(cfg('https://auth.example.org/', key), { url: 'https://auth.example.org', key, siteUrl: site });
  assert.equal(cfg('http://auth.example.org', key), null, 'plain http off the machine');
  assert.equal(cfg('https://user:pw@auth.example.org', key), null, 'credentials in the URL');
  assert.equal(cfg('ftp://127.0.0.1', key), null);
  assert.equal(cfg('not a url', key), null);
  assert.equal(cfg(undefined, key), null);
  assert.equal(cfg('https://auth.example.org', ''), null);
  assert.equal(cfg('https://auth.example.org', 'sb_secret_abcdefgh'), null, 'secret key refused');
  const jwt = (role: string) =>
    ['{"alg":"HS256"}', JSON.stringify({ role })].map((s) => Buffer.from(s).toString('base64url')).join('.') + '.sig';
  assert.ok(cfg('https://auth.example.org', jwt('anon')), 'legacy public key accepted');
  assert.equal(cfg('https://auth.example.org', jwt('authenticated')), null, 'any other legacy role refused');
  // SITE_URL (where email links return): required, an origin only, https or http on this machine.
  assert.equal(parseAuthConfig('https://auth.example.org', key, undefined), null, 'no site URL: not configured');
  assert.equal(parseAuthConfig('https://auth.example.org', key, ''), null, 'empty site URL: not configured');
  assert.equal(cfg('https://auth.example.org', key, 'http://app.example.org'), null, 'plain http site off the machine');
  assert.equal(cfg('https://auth.example.org', key, 'https://app.example.org/path'), null, 'a path is refused');
  assert.equal(cfg('https://auth.example.org', key, 'https://app.example.org/?x=1'), null, 'a query is refused');
  assert.equal(cfg('https://auth.example.org', key, 'javascript:alert(1)'), null);
  assert.equal(cfg('https://auth.example.org', key, 'https://app.example.org/')?.siteUrl, site);
  assert.equal(cfg('http://127.0.0.1:54321', key, 'http://localhost:3000')?.siteUrl, 'http://localhost:3000');
});

test('preview isolation: a hosted database needs a production deployment; everything else fails closed', () => {
  const hosted = 'https://pilot.example.org';
  assert.equal(hostedDatabaseAllowed(hosted, 'production'), true);
  for (const env of ['preview', 'development', 'staging', 'Production', ' production', '', undefined])
    assert.equal(hostedDatabaseAllowed(hosted, env), false, String(env));
  for (const local of ['http://127.0.0.1:54321', 'http://localhost:54321', 'http://[::1]:54321'])
    for (const env of ['preview', 'development', undefined]) assert.equal(hostedDatabaseAllowed(local, env), true);
});

test('preview isolation: a release that could not reach its database is not built', () => {
  const ok = {
    SUPABASE_URL: 'https://pilot.example.org',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abcdefgh',
    SITE_URL: 'https://app.example.org',
    VERCEL_ENV: 'production',
  };
  assert.equal(databaseBuildProblem(ok), null);
  for (const unknown of [undefined, '', 'staging', 'Production']) {
    const problem = databaseBuildProblem({ ...ok, VERCEL_ENV: unknown }) ?? '';
    assert.match(problem, /cannot verify .* Vercel Production/, String(unknown));
  }
  // The reasons name settings, never their values.
  for (const problem of [databaseBuildProblem({ ...ok, VERCEL_ENV: undefined }), databaseBuildProblem({ ...ok, SITE_URL: '' })])
    assert.ok(problem && !problem.includes(ok.SUPABASE_URL) && !problem.includes(ok.SUPABASE_PUBLISHABLE_KEY), problem ?? '');
  for (const broken of [{ SUPABASE_PUBLISHABLE_KEY: '' }, { SITE_URL: undefined }, { SUPABASE_URL: 'not a url' }])
    assert.ok(databaseBuildProblem({ ...ok, ...broken }), JSON.stringify(broken));
  // Builds that must keep working: no settings at all (the landing project), previews, CI and local stacks.
  assert.equal(databaseBuildProblem({ VERCEL_ENV: 'production' }), null);
  assert.equal(databaseBuildProblem({ ...ok, VERCEL_ENV: 'preview' }), null);
  assert.equal(databaseBuildProblem({ SUPABASE_URL: 'http://127.0.0.1:54321' }), null);
});

test('preview isolation: a preview with the production settings still gets no database', () => {
  const names = ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SITE_URL', 'VERCEL_ENV'];
  const before = names.map((n) => [n, process.env[n]] as const);
  try {
    process.env.SUPABASE_URL = 'https://pilot.example.org';
    process.env.SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_abcdefgh';
    process.env.SITE_URL = 'https://app.example.org';
    process.env.VERCEL_ENV = 'preview';
    assert.equal(authConfig(), null);
    delete process.env.VERCEL_ENV;
    assert.equal(authConfig(), null, 'Vercel system variables switched off');
    process.env.VERCEL_ENV = 'production';
    assert.equal(authConfig()?.url, 'https://pilot.example.org');
  } finally {
    for (const [n, v] of before) {
      if (v === undefined) delete process.env[n];
      else process.env[n] = v;
    }
  }
});
