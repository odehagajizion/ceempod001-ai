// CI only (B1 completion): hands the disposable local stack's API URL, mail-catcher URL and PUBLIC key to
// later workflow steps, for the C1 real-Supabase checks (tests/c1-real-supabase.mjs).
//
// Safety:
//   - It runs only where `status` may run: prepareRun (cli-policy.mjs) applies the same allowlist, the same
//     environment refusals and the positive GitHub-hosted runner verification (engine-context.mjs).
//   - It reads `status -o json` in memory and takes exactly three fields: API_URL and the mail-catcher URL
//     (each validated as a local URL by STATUS_FIELDS), and the publishable key (or the legacy anon key, only
//     if its role is anon). Secret, service_role and JWT values are never read, stored or printed.
//   - Output: a GitHub `::add-mask::` command for the key (so it never appears in logs), then fixed messages.
//     Values go only to the job's environment file ($GITHUB_ENV), under C1_LOCAL_* names (not SUPABASE_*,
//     which the CLI wrapper refuses).
import { spawn } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './local-config.mjs';
import { prepareRun } from './cli-policy.mjs';
import { STATUS_FIELDS, createBoundedCollector, parseBoundedJson } from './output-safety.mjs';

const PUBLISHABLE = /^sb_publishable_[A-Za-z0-9_-]{8,200}$/;
const JWT = /^[A-Za-z0-9_-]{10,2000}\.[A-Za-z0-9_-]{10,4000}\.[A-Za-z0-9_-]{10,2000}$/;

/** The public key from a parsed status object: publishable first, else a legacy key whose role is anon. */
export function publicKeyFrom(status) {
  const pub = status.PUBLISHABLE_KEY;
  if (typeof pub === 'string' && PUBLISHABLE.test(pub)) return pub;
  const anon = status.ANON_KEY;
  if (typeof anon === 'string' && JWT.test(anon)) {
    try {
      const claims = JSON.parse(Buffer.from(anon.split('.')[1], 'base64url').toString('utf8'));
      if (claims && claims.role === 'anon') return anon;
    } catch {
      return null;
    }
  }
  return null;
}

function fail(message) {
  console.error(`ci-local-env: ${message}`);
  process.exit(1);
}

async function main() {
  const envFile = process.env.GITHUB_ENV;
  if (!envFile) fail('GITHUB_ENV is not set: this script runs only in GitHub Actions.');
  const plan = prepareRun({ args: ['status'], env: process.env, root: ROOT });
  if (!plan.ok) fail(plan.reason);
  const out = createBoundedCollector();
  const code = await new Promise((resolve) => {
    const child = spawn(plan.bin, ['status', '-o', 'json'], {
      cwd: ROOT,
      env: plan.childEnv,
      shell: false,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (c) => out.push(c));
    child.on('error', () => resolve(127));
    child.on('close', (c) => resolve(c ?? 1));
  });
  if (code !== 0) fail(`status failed (exit code ${code}); output not displayed.`);
  if (out.overflow) fail('status output too large; not displayed.');
  const parsed = parseBoundedJson(out.text());
  if (!parsed.ok || !parsed.value || typeof parsed.value !== 'object')
    fail('status output not recognised.');
  const status = parsed.value;
  const api = STATUS_FIELDS.API_URL.show(status.API_URL);
  const mailField = status.MAILPIT_URL !== undefined ? 'MAILPIT_URL' : 'INBUCKET_URL';
  const mail = STATUS_FIELDS[mailField].show(status[mailField]);
  const key = publicKeyFrom(status);
  if (!api) fail('API_URL missing or not a local URL.');
  if (!mail) fail('mail-catcher URL missing or not a local URL.');
  if (!key) fail('no publishable or anon key found (secret keys are never used).');
  process.stdout.write(`::add-mask::${key}\n`);
  appendFileSync(
    envFile,
    `C1_LOCAL_AUTH_URL=${api}\nC1_LOCAL_MAIL_URL=${mail}\nC1_LOCAL_AUTH_KEY=${key}\n`,
  );
  console.log(
    `ci-local-env: local API ${api}, mail catcher ${mail}, public key masked; written to the job environment.`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
