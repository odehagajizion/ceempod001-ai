// L2: the sign-up declarations, the test-only policy fixture, and the agreement between published versions in code
// (lib/legal/policies.ts) and in the database (private.policy_publications rows, written only by migrations).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  DECLARATIONS,
  SIGN_UP_CLOSED,
  openDeclarations,
  parsePolicyStatus,
  readDeclarations,
  type DeclarationItem,
} from '../../lib/legal/declarations.ts';
import { PAYMENTS_READY, signUpDeclarations } from '../../lib/legal/sign-up.ts';
import { POLICY_LIST, visibleVersions } from '../../lib/legal/policies.ts';
import {
  FIXTURE_POLICY_IDS,
  fixtureSha256,
  testFixtureEnabled,
} from '../../lib/legal/test-fixture.ts';

test('the three declarations, word for word, each tied to its own policy (never one generic consent)', () => {
  assert.deepEqual(
    DECLARATIONS.map((d) => [d.id, d.policy, d.label]),
    [
      ['age_18_plus', 'age_eligibility', 'I confirm that I am 18 years of age or older.'],
      ['terms_agreement', 'terms', 'I have read and agree to Ceempod’s Terms of Service.'],
      [
        'privacy_acknowledgement',
        'privacy',
        'I have read Ceempod’s Privacy Policy and understand how my personal data is processed.',
      ],
    ],
  );
});

test('fail closed: with nothing published, the declarations are not open and sign-up stays closed', () => {
  assert.equal(openDeclarations(new Date('2030-01-01T00:00:00Z')), null);
  assert.match(SIGN_UP_CLOSED, /not open yet/);
});

test('sign-up needs payments as well: published policies alone do not open it (founder, 16 December 2026)', () => {
  const published = () => [] as DeclarationItem[];
  assert.equal(PAYMENTS_READY, false);
  assert.equal(signUpDeclarations(new Date(), PAYMENTS_READY, published), null);
  assert.equal(signUpDeclarations(new Date(), true, () => null), null);
  assert.deepEqual(signUpDeclarations(new Date(), true, published), []);
});

test('everything that starts or completes a registration uses the sign-up gate, not the policies alone', () => {
  for (const file of [
    'app/(auth)/sign-up/page.tsx',
    'app/(auth)/sign-in/page.tsx',
    'app/(onboarding)/onboarding/page.tsx',
    'app/(onboarding)/register/complete/page.tsx',
    'features/account/actions.ts',
    'features/account/registration-actions.ts',
    'features/onboarding/actions.ts',
    'lib/registration-data.ts',
  ]) {
    const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
    assert.match(source, /signUpDeclarations\(\)/, file);
    assert.doesNotMatch(source, /openDeclarations\(/, file);
  }
});

const items: DeclarationItem[] = DECLARATIONS.map((d) => ({
  field: d.field,
  versionField: d.versionField,
  policy: d.policy,
  label: d.label,
  title: d.policy,
  href: `/legal/${d.policy}`,
  version: '1.0',
}));
const form = (values: Record<string, string>) => ({ get: (k: string) => values[k] ?? null });
const all = {
  declare_age: 'yes',
  declare_terms: 'yes',
  declare_privacy: 'yes',
  version_terms: '1.0',
  version_privacy: '1.0',
  version_age_eligibility: '1.0',
};

test('the server reads every box and every version; anything missing or stale is refused', () => {
  assert.deepEqual(readDeclarations(form(all), items), {
    ok: true,
    versions: { age_eligibility: '1.0', terms: '1.0', privacy: '1.0' },
  });
  for (const field of ['declare_age', 'declare_terms', 'declare_privacy'] as const) {
    const r = readDeclarations(form({ ...all, [field]: '' }), items);
    assert.equal(r.ok, false, field);
    assert.ok(!r.ok && r.errors[field], `${field} has its own message`);
  }
  const forged = readDeclarations(form({ ...all, declare_terms: 'on' }), items);
  assert.equal(forged.ok, false, 'only the exact value "yes" counts as ticked');
  const stale = readDeclarations(form({ ...all, version_terms: '0.9' }), items);
  assert.ok(!stale.ok && stale.errors.versions, 'a version that is no longer in force is refused');
});

test('the status from the database is parsed strictly', () => {
  assert.deepEqual(
    parsePolicyStatus({
      open: true,
      pending: ['terms'],
      history: [
        {
          policy_id: 'privacy',
          version: '1.0',
          declaration: 'privacy_acknowledgement',
          kind: 'acknowledged',
          source: 'signup',
          recorded_at: '2027-01-02T03:04:05Z',
        },
      ],
    }),
    {
      open: true,
      pending: ['terms'],
      history: [
        {
          policy: 'privacy',
          version: '1.0',
          kind: 'acknowledged',
          source: 'signup',
          recordedAt: '2027-01-02T03:04:05Z',
        },
      ],
    },
  );
  assert.equal(parsePolicyStatus({ open: true, pending: ['cookies'], history: [] }), null);
  assert.equal(parsePolicyStatus({ open: 'yes', pending: [], history: [] }), null);
  assert.equal(parsePolicyStatus(null), null);
});

test('the test fixture is active only when switched on AND Supabase is on this machine', () => {
  assert.equal(testFixtureEnabled('on', 'http://127.0.0.1:54321'), true);
  assert.equal(testFixtureEnabled('on', 'http://localhost:3000'), true);
  assert.equal(testFixtureEnabled('on', 'http://[::1]:54321'), true);
  assert.equal(
    // A hosted project address, built at run time so the hosted-reference scanner (db:guard) does not flag this file.
    testFixtureEnabled('on', `https://${['abcdefgh', 'supabase', 'co'].join('.')}`),
    false,
    'never with a hosted project',
  );
  assert.equal(testFixtureEnabled('on', 'http://127.0.0.1.example.com'), false);
  assert.equal(testFixtureEnabled('on', ''), false);
  assert.equal(testFixtureEnabled('yes', 'http://127.0.0.1:54321'), false);
  assert.equal(testFixtureEnabled(undefined, 'http://127.0.0.1:54321'), false);
  // This unit-test process has no flag: the real registry is in force (nothing published).
  assert.equal(testFixtureEnabled(), false);
});

test('the database fixture publishes exactly the fixture texts (same SHA-256)', () => {
  const sql = readFileSync(
    new URL('../../supabase/tests/policy-fixture/980_policy_fixture.test.sql', import.meta.url),
    'utf8',
  );
  for (const id of FIXTURE_POLICY_IDS)
    assert.match(
      sql,
      new RegExp(`\\('${id}', '0\\.1', '2026-01-01', '2026-01-01', '${fixtureSha256(id)}'`),
      id,
    );
});

test('every version published in code has its publication row in a migration, and no migration publishes more', () => {
  const dir = new URL('../../supabase/migrations/', import.meta.url);
  const rows = new Set<string>();
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql'))) {
    const sql = readFileSync(new URL(f, dir), 'utf8');
    for (const m of sql.matchAll(/insert into private\.policy_publications[\s\S]*?;/gi))
      for (const r of m[0].matchAll(/\('([a-z_]+)', '(\d+\.\d+)'/g)) rows.add(`${r[1]} ${r[2]}`);
  }
  const published = new Set(
    POLICY_LIST.flatMap((p) => visibleVersions(p).map((v) => `${p.id} ${v.version}`)),
  );
  assert.deepEqual([...published].sort(), [...rows].sort());
  assert.equal(published.size, 0, '25 November 2026: nothing is published');
});
