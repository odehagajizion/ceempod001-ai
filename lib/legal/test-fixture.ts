/**
 * TEST-ONLY policy publication (L2). Never a Ceempod policy.
 *
 * Sign-up stays closed until the Terms, the Privacy Policy and the Age and Eligibility Policy are published (fail
 * closed). Automated tests still need to exercise the open sign-up and the declarations, so they can switch on this
 * fixture: three clearly labelled test texts, "published" as version 0.1.
 *
 * It is active ONLY when BOTH hold:
 *   - CEEMPOD_TEST_POLICY_FIXTURE=on in the server's environment, and
 *   - SUPABASE_URL points at this machine (127.0.0.1, localhost or ::1): the test stand-in or a local stack.
 * A deployment points at a hosted Supabase project, so the fixture can never appear there, whatever the variable
 * says. The database side is supabase/tests/policy-fixture (CI-only, local stack), with the same texts' SHA-256.
 */
import { createHash } from 'node:crypto';

export const FIXTURE_FLAG = 'CEEMPOD_TEST_POLICY_FIXTURE';
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/** Whether the test fixture is active: the flag is "on" AND Supabase is on this machine. Arguments for tests only. */
export function testFixtureEnabled(
  flag: string | undefined = process.env.CEEMPOD_TEST_POLICY_FIXTURE,
  supabaseUrl: string | undefined = process.env.SUPABASE_URL,
): boolean {
  if (flag !== 'on') return false;
  try {
    return LOOPBACK.has(new URL(supabaseUrl ?? '').hostname);
  } catch {
    return false;
  }
}

export const FIXTURE_POLICY_IDS = ['terms', 'privacy', 'age_eligibility'] as const;
export type FixturePolicyId = (typeof FIXTURE_POLICY_IDS)[number];

const NAME: Record<FixturePolicyId, string> = {
  terms: 'Terms of Service',
  privacy: 'Privacy Policy',
  age_eligibility: 'Age and Eligibility Policy',
};

/** The fixture texts. Their SHA-256 must match supabase/tests/policy-fixture (a unit test checks). */
export const FIXTURE_TEXT: Readonly<Record<FixturePolicyId, string>> = Object.fromEntries(
  FIXTURE_POLICY_IDS.map((id) => [
    id,
    `## Test fixture: not a Ceempod policy\n\nThis text is not Ceempod's ${NAME[id]}. It is published only by automated tests running against a local development stack, so that sign-up and the sign-up declarations can be tested while the real policies are not yet published.\n`,
  ]),
) as Record<FixturePolicyId, string>;

export const FIXTURE_VERSION = '0.1';
export const FIXTURE_DATE = '2026-01-01';
export const fixtureContentKey = (id: FixturePolicyId) => `fixture-${id}-${FIXTURE_VERSION}`;
export const fixtureSha256 = (id: FixturePolicyId) =>
  createHash('sha256').update(FIXTURE_TEXT[id]).digest('hex');
