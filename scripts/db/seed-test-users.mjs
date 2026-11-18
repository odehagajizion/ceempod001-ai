// Local Auth fixture accounts (B1 handoff rev 8 §6.6). One of the two files allowed to reference the
// service-role key (§6.5; eslint.config.mjs names this exact path).
//
// After `db:start` or `db:reset`, creates synthetic accounts in the LOCAL Auth service through its admin
// API, with fixed UUIDs so tests are deterministic. It never inserts into auth.users by SQL.
//
// These accounts are TEST FIXTURES ONLY. They are not Ceempod authentication, sign-up, identity, member
// records, profiles or roles: no application code reads them, they carry no roles or app metadata, and
// every db:reset deletes them. The names mirror design personas only to make test intent readable.
//
// Safety, in order: the link-state check L1 to L4; assert-local on the API URL; then the admin calls. The
// key and the password are never printed. Inputs come from export-local-env.mjs (CI) or the developer's
// own environment: CEEMPOD_LOCAL_API_URL and CEEMPOD_LOCAL_SERVICE_ROLE_KEY. No fallback to defaults.
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertLocal } from './assert-local.mjs';
import { checkLinkState, describeFailures } from './link-state.mjs';

/** Local-only shared test password. Never reuse it anywhere; it exists only on disposable local stacks. */
export const LOCAL_ONLY_FIXTURE_PASSWORD = 'local-only-fixture-password-b1';

const id = (n) => `b1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const FIXTURE_ACCOUNTS = Object.freeze(
  [
    'amara.member',
    'tunde.founder',
    'ife.member',
    'kojo.member',
    'halima.reviewer',
    'nwosu.guild',
    'eze.safety',
    'danjuma.safetylead',
    'lead.guild',
    'outsider',
  ].map((local, i) => Object.freeze({ id: id(i + 1), email: `${local}@example.test` })),
);

/** Creates one account; an account that already exists with the same id counts as done. */
async function createAccount(api, key, account, fetchImpl) {
  const res = await fetchImpl(`${api}/auth/v1/admin/users`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      id: account.id,
      email: account.email,
      password: LOCAL_ONLY_FIXTURE_PASSWORD,
      email_confirm: true,
    }),
  });
  if (res.ok) return 'created';
  if (res.status === 422) {
    const check = await fetchImpl(`${api}/auth/v1/admin/users/${account.id}`, {
      headers: { apikey: key, authorization: `Bearer ${key}` },
    });
    if (check.ok) return 'exists';
  }
  return `failed (HTTP ${res.status})`;
}

export async function seedFixtureAccounts({ env = process.env, fetchImpl = fetch, home } = {}) {
  const link = checkLinkState({ env, ...(home ? { home } : {}) });
  if (!link.ok) throw new Error(`link-state: ${describeFailures(link)}`);
  const api = env.CEEMPOD_LOCAL_API_URL;
  const key = env.CEEMPOD_LOCAL_SERVICE_ROLE_KEY;
  if (!api || !key)
    throw new Error(
      'CEEMPOD_LOCAL_API_URL and CEEMPOD_LOCAL_SERVICE_ROLE_KEY are required (no defaults).',
    );
  assertLocal(['CEEMPOD_LOCAL_API_URL'], env);
  const base = api.replace(/\/+$/, '');
  const results = [];
  for (const account of FIXTURE_ACCOUNTS)
    results.push({
      email: account.email,
      result: await createAccount(base, key, account, fetchImpl),
    });
  return results;
}

async function main() {
  try {
    const results = await seedFixtureAccounts();
    for (const r of results) console.log(`seed-test-users: ${r.email} ${r.result}`);
    if (results.some((r) => r.result.startsWith('failed'))) process.exit(1);
    console.log(`seed-test-users: ${results.length} local fixture accounts ready.`);
  } catch (e) {
    console.error(`seed-test-users: refusing: ${e.message}`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
