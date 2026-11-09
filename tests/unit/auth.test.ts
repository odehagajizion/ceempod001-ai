// Batch C1: authentication rules (lib/auth/policy.ts) and auth settings (lib/auth/config.ts).
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { parseAuthConfig } from '../../lib/auth/config.ts';
import {
  FAILURE_MESSAGES,
  PROTECTED_PREFIXES,
  classifyAuthError,
  isAuthOnlyPath,
  isProtectedPath,
  noticeReason,
  otpLinkType,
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

test('notice reasons and link types accept only fixed codes', () => {
  assert.equal(noticeReason('expired'), 'expired');
  assert.equal(noticeReason('signed-out'), 'signed-out');
  assert.equal(noticeReason('<script>'), null);
  assert.equal(noticeReason(['expired']), null);
  assert.equal(otpLinkType('recovery'), 'recovery');
  assert.equal(otpLinkType('magiclink-admin'), null);
});

test('auth settings: https or loopback http only, and never a secret key', () => {
  const key = 'sb_publishable_abcdefgh';
  assert.deepEqual(parseAuthConfig('http://127.0.0.1:54321', key), { url: 'http://127.0.0.1:54321', key });
  assert.deepEqual(parseAuthConfig('https://auth.example.org/', key), { url: 'https://auth.example.org', key });
  assert.equal(parseAuthConfig('http://auth.example.org', key), null, 'plain http off the machine');
  assert.equal(parseAuthConfig('https://user:pw@auth.example.org', key), null, 'credentials in the URL');
  assert.equal(parseAuthConfig('ftp://127.0.0.1', key), null);
  assert.equal(parseAuthConfig('not a url', key), null);
  assert.equal(parseAuthConfig(undefined, key), null);
  assert.equal(parseAuthConfig('https://auth.example.org', ''), null);
  assert.equal(parseAuthConfig('https://auth.example.org', 'sb_secret_abcdefgh'), null, 'secret key refused');
  const jwt = (role: string) =>
    ['{"alg":"HS256"}', JSON.stringify({ role })].map((s) => Buffer.from(s).toString('base64url')).join('.') + '.sig';
  assert.ok(parseAuthConfig('https://auth.example.org', jwt('anon')), 'legacy public key accepted');
  assert.equal(parseAuthConfig('https://auth.example.org', jwt('authenticated')), null, 'any other legacy role refused');
});
