// Test setup for the API-level checks (B1 handoff rev 8 §6.4 Layer 2). The ONLY place a service-role
// value is held in test code (V3). It is not exported: callers get a function that performs one admin
// request, never the key. Inputs come from scripts/db/export-local-env.mjs (CI) or the developer's own
// environment. No fallback: a missing value fails the run.
import { assertLocal } from '../../../scripts/db/assert-local.mjs';
import { checkLinkState, describeFailures } from '../../../scripts/db/link-state.mjs';
import { LOCAL_ONLY_FIXTURE_PASSWORD } from '../../../scripts/db/seed-test-users.mjs';

const link = checkLinkState();
if (!link.ok) throw new Error(`link-state: ${describeFailures(link)}`);
for (const name of [
  'CEEMPOD_LOCAL_API_URL',
  'CEEMPOD_LOCAL_PUBLISHABLE_KEY',
  'CEEMPOD_LOCAL_SERVICE_ROLE_KEY',
])
  if (!process.env[name]) throw new Error(`${name} is required (set by npm run db:export-env).`);
assertLocal(['CEEMPOD_LOCAL_API_URL']);

export const API = process.env.CEEMPOD_LOCAL_API_URL.replace(/\/+$/, '');
export const PUBLISHABLE = process.env.CEEMPOD_LOCAL_PUBLISHABLE_KEY;
const serviceRoleKey = process.env.CEEMPOD_LOCAL_SERVICE_ROLE_KEY;

/** One admin request with the service key; the key itself never leaves this module. */
export function adminFetch(path, init = {}) {
  return fetch(`${API}${path}`, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      apikey: serviceRoleKey,
      authorization: `Bearer ${serviceRoleKey}`,
    },
  });
}

/** A real local session for a synthetic fixture account (§6.6). Returns the access token. */
export async function fixtureSession(email) {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: LOCAL_ONLY_FIXTURE_PASSWORD }),
  });
  if (!res.ok) throw new Error(`fixture sign-in failed for ${email} (HTTP ${res.status})`);
  const body = await res.json();
  if (typeof body.access_token !== 'string')
    throw new Error('fixture sign-in returned no access token');
  return body.access_token;
}
