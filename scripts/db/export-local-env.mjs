// CI only (B1 handoff rev 8 §7.6; decision D-4): hands the disposable local stack's URLs and keys to later
// steps of the same workflow job. One of the two files allowed to reference the service-role key (§6.5;
// eslint.config.mjs names this exact path).
//
// Safety:
//   - prepareRun (cli-policy.mjs) runs first: the link-state check L1 to L4, the environment refusals, the
//     command allowlist and the positive GitHub-hosted runner verification (engine-context.mjs).
//   - `status -o json` is read in memory, never echoed. EVERY URL-valued field in it must be a local URL
//     (STATUS_FIELDS, assert-local rules); one non-local URL and the script writes nothing and exits 1.
//   - Keys: the publishable key (or a legacy key whose role is anon) and the service key (the secret key,
//     or a legacy key whose role is service_role). Each is masked with `::add-mask::` before it is written.
//   - Values go only to the job's environment file ($GITHUB_ENV). Names are CEEMPOD_LOCAL_* and C1_LOCAL_*,
//     never SUPABASE_* (which the CLI wrapper refuses). `.env.local` is never written. No fallback: a
//     missing value is a failure, never a default.
//
// D-4 mapping (CLI 3.0.0 `status -o json` -> job environment):
//   API_URL                          -> CEEMPOD_LOCAL_API_URL, C1_LOCAL_AUTH_URL
//   MAILPIT_URL (or INBUCKET_URL)    -> CEEMPOD_LOCAL_MAIL_URL, C1_LOCAL_MAIL_URL
//   PUBLISHABLE_KEY (or ANON_KEY)    -> CEEMPOD_LOCAL_PUBLISHABLE_KEY, C1_LOCAL_AUTH_KEY   (masked)
//   SECRET_KEY (or SERVICE_ROLE_KEY) -> CEEMPOD_LOCAL_SERVICE_ROLE_KEY                     (masked)
// The app itself reads SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY (D-4); CI sets those per step when needed.
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './local-config.mjs';
import { prepareRun } from './cli-policy.mjs';
import { STATUS_FIELDS, createBoundedCollector, parseBoundedJson } from './output-safety.mjs';

const PUBLISHABLE = /^sb_publishable_[A-Za-z0-9_-]{8,200}$/;
const SECRET = /^sb_secret_[A-Za-z0-9_-]{8,200}$/;
const JWT = /^[A-Za-z0-9_-]{10,2000}\.[A-Za-z0-9_-]{10,4000}\.[A-Za-z0-9_-]{10,2000}$/;

function jwtRole(token) {
  if (typeof token !== 'string' || !JWT.test(token)) return null;
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    return claims && typeof claims.role === 'string' ? claims.role : null;
  } catch {
    return null;
  }
}

/** The public key from a parsed status object: publishable first, else a legacy key whose role is anon. */
export function publicKeyFrom(status) {
  const pub = status.PUBLISHABLE_KEY;
  if (typeof pub === 'string' && PUBLISHABLE.test(pub)) return pub;
  return jwtRole(status.ANON_KEY) === 'anon' ? status.ANON_KEY : null;
}

/** The service key: the secret key first, else a legacy key whose role is service_role. */
export function serviceKeyFrom(status) {
  const secret = status.SECRET_KEY;
  if (typeof secret === 'string' && SECRET.test(secret)) return secret;
  return jwtRole(status.SERVICE_ROLE_KEY) === 'service_role' ? status.SERVICE_ROLE_KEY : null;
}

/**
 * Every URL-valued field of the status object must be local. Returns the names that are not (a field whose
 * name ends in _URL with no known validator is refused too: unknown is not local).
 */
export function nonLocalUrlFields(status) {
  const bad = [];
  for (const [name, value] of Object.entries(status)) {
    if (!/_URL$/.test(name)) continue;
    const field = STATUS_FIELDS[name];
    if (!field || !field.show(value)) bad.push(name);
  }
  return bad.sort();
}

/** Builds the lines for $GITHUB_ENV and the mask commands, or { error } naming only fields. */
export function exportPlan(status) {
  const bad = nonLocalUrlFields(status);
  if (bad.length) return { error: `non-local or unrecognised URL fields: ${bad.join(', ')}` };
  const api = STATUS_FIELDS.API_URL.show(status.API_URL);
  const mailField = status.MAILPIT_URL !== undefined ? 'MAILPIT_URL' : 'INBUCKET_URL';
  const mail =
    status[mailField] === undefined ? null : STATUS_FIELDS[mailField].show(status[mailField]);
  const pub = publicKeyFrom(status);
  const service = serviceKeyFrom(status);
  if (!api) return { error: 'API_URL missing or not a local URL' };
  if (!mail) return { error: 'mail-catcher URL missing or not a local URL' };
  if (!pub) return { error: 'no publishable or anon key found' };
  if (!service) return { error: 'no secret or service-role key found' };
  return {
    masks: [pub, service],
    lines: [
      `CEEMPOD_LOCAL_API_URL=${api}`,
      `CEEMPOD_LOCAL_MAIL_URL=${mail}`,
      `CEEMPOD_LOCAL_PUBLISHABLE_KEY=${pub}`,
      `CEEMPOD_LOCAL_SERVICE_ROLE_KEY=${service}`,
      `C1_LOCAL_AUTH_URL=${api}`,
      `C1_LOCAL_MAIL_URL=${mail}`,
      `C1_LOCAL_AUTH_KEY=${pub}`,
    ],
    summary: `local API ${api}, mail catcher ${mail}, publishable key and service key masked`,
  };
}

function fail(message) {
  console.error(`export-local-env: ${message}`);
  process.exit(1);
}

async function main() {
  const envFile = process.env.GITHUB_ENV;
  if (!envFile) fail('GITHUB_ENV is not set: this script runs only in GitHub Actions.');
  const plan = prepareRun({ args: ['status'], env: process.env, root: ROOT });
  if (!plan.ok) fail(plan.reason);
  const out = createBoundedCollector();
  const code = await new Promise((done) => {
    const child = spawn(plan.bin, ['status', '-o', 'json'], {
      cwd: ROOT,
      env: plan.childEnv,
      shell: false,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (c) => out.push(c));
    child.on('error', () => done(127));
    child.on('close', (c) => done(c ?? 1));
  });
  if (code !== 0) fail(`status failed (exit code ${code}); output not displayed.`);
  if (out.overflow) fail('status output too large; not displayed.');
  const parsed = parseBoundedJson(out.text());
  if (!parsed.ok || !parsed.value || typeof parsed.value !== 'object')
    fail('status output not recognised.');
  const result = exportPlan(parsed.value);
  if (result.error) fail(`${result.error}; nothing written.`);
  for (const m of result.masks) process.stdout.write(`::add-mask::${m}\n`);
  appendFileSync(envFile, result.lines.join('\n') + '\n');
  console.log(`export-local-env: ${result.summary}; written to the job environment.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
