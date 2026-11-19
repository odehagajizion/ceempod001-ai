// MFA batch (spec v3 §8.3) against the REAL local Auth service, through the installed SDK
// (@supabase/supabase-js, publishable key, real password sessions). Fixture account: danjuma (08), used by
// no other test. Codes are computed from the enrolment setup key (tests/db/helpers/totp.mjs). The account
// is left with no factor at the end. Behaviour that Supabase decides and the spec only records (A-3, A-6) is
// logged, not asserted.
import { createClient } from '@supabase/supabase-js';
import { afterAll, describe, expect, test } from 'vitest';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../../../scripts/db/seed-test-users.mjs';
import { aalOf, totp } from '../helpers/totp.mjs';
import { API, PUBLISHABLE } from './setup.mjs';

const EMAIL = 'danjuma.safetylead@example.test';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Waits for the next 30-second TOTP step, so a code is never one already used (A-3 may refuse reuse). */
async function nextStep() {
  const step = () => Math.floor(Date.now() / 30000);
  const s = step();
  while (step() === s) await sleep(250);
}
const client = () =>
  createClient(API, PUBLISHABLE, { auth: { persistSession: false, autoRefreshToken: false } });

async function signedIn() {
  const c = client();
  const { data, error } = await c.auth.signInWithPassword({
    email: EMAIL,
    password: LOCAL_ONLY_FIXTURE_PASSWORD,
  });
  if (error || !data.session) throw new Error('fixture sign-in failed');
  return { c, session: data.session };
}

/** Removes every factor of the fixture account (a verified one needs an aal2 session first). */
async function cleanUp(secret) {
  const { c } = await signedIn();
  const listed = await c.auth.mfa.listFactors();
  for (const f of listed.data?.all ?? []) {
    if (f.status === 'verified' && secret)
      await c.auth.mfa.challengeAndVerify({ factorId: f.id, code: totp(secret) });
    await c.auth.mfa.unenroll({ factorId: f.id });
  }
}

describe('MFA through the real local Auth service', () => {
  let secret = '';
  afterAll(async () => cleanUp(secret), 60_000);

  test('A-1, A-2, A-4, A-7: enrol, refuse wrong and old codes, verify to aal2, keep aal2 on refresh', async () => {
    await cleanUp('');
    const { c, session } = await signedIn();
    expect(aalOf(session.access_token)).toBe('aal1');

    const enrolled = await c.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Authenticator app',
      issuer: 'Ceempod',
    });
    expect(enrolled.error).toBeNull();
    const factorId = enrolled.data.id;
    secret = enrolled.data.totp.secret;

    // A-4: an abandoned (unverified) enrolment grants nothing: the factor stays unverified, the token aal1.
    const before = await c.auth.mfa.listFactors();
    expect(before.data.all.find((f) => f.id === factorId)?.status).toBe('unverified');
    expect((await c.auth.mfa.getAuthenticatorAssuranceLevel()).data.currentLevel).toBe('aal1');

    // A-2: a wrong code and a code from two steps ago are refused.
    const wrong = await c.auth.mfa.challengeAndVerify({
      factorId,
      code: totp(secret) === '000000' ? '111111' : '000000',
    });
    expect(wrong.error).not.toBeNull();
    const old = await c.auth.mfa.challengeAndVerify({ factorId, code: totp(secret, -2) });
    expect(old.error).not.toBeNull();

    // A-1: the current code verifies the factor and raises the session to aal2.
    const ok = await c.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) });
    expect(ok.error).toBeNull();
    expect(aalOf(ok.data.access_token)).toBe('aal2');
    const after = await c.auth.mfa.listFactors();
    expect(after.data.totp.map((f) => f.id)).toEqual([factorId]);

    // A-3 (recorded): reusing the accepted code within its window.
    const reuse = await c.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) });
    console.log(
      `A-3 (recorded): reusing an accepted code was ${reuse.error ? 'refused' : 'accepted'}`,
    );

    // A-7: a refresh keeps aal2.
    const refreshed = await c.auth.refreshSession();
    expect(refreshed.error).toBeNull();
    expect(aalOf(refreshed.data.session.access_token)).toBe('aal2');
  }, 60_000);

  test('A-5, A-6: removal needs aal2, then the session drops to aal1; second enrolment at aal1 recorded', async () => {
    expect(secret).not.toBe('');
    // A new sign-in starts at aal1 even though a verified factor exists.
    const { c: low, session: lowSession } = await signedIn();
    expect(aalOf(lowSession.access_token)).toBe('aal1');
    expect((await low.auth.mfa.getAuthenticatorAssuranceLevel()).data.nextLevel).toBe('aal2');
    const factorId = (await low.auth.mfa.listFactors()).data.totp[0].id;

    // A-6 (recorded): enrolling a second factor at aal1 while one is verified.
    const second = await low.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'Second app',
      issuer: 'Ceempod',
    });
    console.log(
      `A-6 (recorded): a second enrolment at aal1 with a verified factor was ${second.error ? 'refused' : 'accepted'}`,
    );
    if (!second.error) await low.auth.mfa.unenroll({ factorId: second.data.id }); // A-5: unverified, at aal1

    // A-5: removing the verified factor at aal1 is refused.
    const refused = await low.auth.mfa.unenroll({ factorId });
    expect(refused.error).not.toBeNull();
    expect((await low.auth.mfa.listFactors()).data.totp.map((f) => f.id)).toEqual([factorId]);

    // Step up (with a fresh code), remove, refresh: the session is aal1 again.
    await nextStep();
    const up = await low.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) });
    expect(up.error).toBeNull();
    expect(aalOf(up.data.access_token)).toBe('aal2');
    const removed = await low.auth.mfa.unenroll({ factorId });
    expect(removed.error).toBeNull();
    const refreshed = await low.auth.refreshSession();
    expect(refreshed.error).toBeNull();
    expect(aalOf(refreshed.data.session.access_token)).toBe('aal1');
    expect((await low.auth.mfa.listFactors()).data.all).toEqual([]);
    secret = '';
  }, 60_000);
});
