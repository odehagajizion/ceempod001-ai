// MFA batch (spec v3 §8.2): the pure rules behind enrolment, step-up and the interface's Guild gate.
import assert from 'node:assert/strict';
import test from 'node:test';
import { MFA_MESSAGES, hasVerifiedTotp, isTotpCode, isVerifiedTotp, ownFactor } from '../../lib/auth/mfa.ts';
import { safeNext } from '../../lib/auth/policy.ts';
import { PILOT_LIMITS } from '../../lib/auth/throttle.ts';
import { effectiveRoles, needsGuildStepUp } from '../../lib/roles.ts';

test('codes: exactly six digits', () => {
  for (const ok of ['000000', '123456', '987654']) assert.equal(isTotpCode(ok), true, ok);
  for (const bad of ['', '12345', '1234567', '12 456', 'abcdef', '１２３４５６', ' 123456', null, 123456])
    assert.equal(isTotpCode(bad), false, String(bad));
});

test('only verified TOTP factors count (M-1)', () => {
  assert.equal(isVerifiedTotp({ id: 'a', factor_type: 'totp', status: 'verified' }), true);
  assert.equal(isVerifiedTotp({ id: 'a', factor_type: 'totp', status: 'unverified' }), false);
  for (const t of ['phone', 'webauthn', 'recovery_code'])
    assert.equal(isVerifiedTotp({ id: 'a', factor_type: t, status: 'verified' }), false, t);
  assert.equal(hasVerifiedTotp([{ id: 'x', factor_type: 'phone', status: 'verified' }]), false);
  assert.equal(hasVerifiedTotp([{ id: 'x', factor_type: 'totp', status: 'verified' }]), true);
  for (const bad of [undefined, null, 'totp', {}, [null], [{ factor_type: 'totp' }]])
    assert.equal(hasVerifiedTotp(bad), false, JSON.stringify(bad));
});

test('a factor id from the form is accepted only if it is the member’s own', () => {
  const mine = [{ id: 'f1', factor_type: 'totp', status: 'verified' }];
  assert.equal(ownFactor(mine, 'f1')?.id, 'f1');
  assert.equal(ownFactor(mine, 'someone-else'), null);
  assert.equal(ownFactor(mine, 42), null);
  assert.equal(ownFactor(null, 'f1'), null);
});

test('messages are fixed and never echo the Auth service', () => {
  for (const m of Object.values(MFA_MESSAGES)) {
    assert.ok(m.length > 10 && m.length < 140, m);
    assert.doesNotMatch(m, /aal|factor_id|challenge|jwt|supabase/i, m);
  }
});

test('Guild roles need aal2 AND a verified TOTP factor; reviewer is unaffected', () => {
  assert.deepEqual(effectiveRoles(['guild_lead', 'reviewer'], 'aal2', true), ['guild_lead', 'reviewer']);
  assert.deepEqual(effectiveRoles(['guild_lead', 'reviewer'], 'aal2', false), ['reviewer']);
  assert.deepEqual(effectiveRoles(['guild_lead', 'reviewer'], 'aal1', true), ['reviewer']);
  assert.deepEqual(effectiveRoles(['reviewer'], 'aal1', false), ['reviewer']);
});

test('step-up is needed only for an active Guild assignment below aal2 (M-4)', () => {
  assert.equal(needsGuildStepUp(['guild_reviewer'], 'aal1'), true);
  assert.equal(needsGuildStepUp(['guild_reviewer'], 'aal2'), false);
  assert.equal(needsGuildStepUp(['reviewer'], 'aal1'), false);
  assert.equal(needsGuildStepUp([], 'aal1'), false);
  assert.equal(needsGuildStepUp(['guild_lead'], undefined), true);
});

test('step-up continues only to a safe internal path', () => {
  assert.equal(safeNext('/guild'), '/guild');
  assert.equal(safeNext('/settings/security'), '/settings/security');
  assert.equal(safeNext('https://evil.example/guild'), '/home');
  assert.equal(safeNext('//evil.example'), '/home');
  assert.equal(safeNext('/auth/mfa?next=/guild'), '/home');
});

test('the MFA attempt limit matches the approved per-account sign-in limit', () => {
  assert.deepEqual(PILOT_LIMITS.mfaPerAccount, PILOT_LIMITS.signInPerAccountClient);
});
