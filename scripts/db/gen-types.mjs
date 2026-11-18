// Generated database types (B1 handoff rev 8; decision D-6: commit the types, with a drift check).
//
//   node scripts/db/gen-types.mjs           write lib/supabase/database.types.ts from the local stack
//   node scripts/db/gen-types.mjs --check   fail if the committed file differs from the local stack
//
// Runs `gen types --lang typescript --schema public` through prepareRun (cli-policy.mjs): the link-state
// check L1 to L4, the environment refusals, the allowlist and the positive runner verification all apply.
// The CLI's output is collected in memory (bounded) and must look like generated TypeScript before it is
// written or compared; it is never echoed.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './local-config.mjs';
import { prepareRun } from './cli-policy.mjs';
import { createBoundedCollector } from './output-safety.mjs';

export const TYPES_FILE = join('lib', 'supabase', 'database.types.ts');
export const DRIFT_FILE = join('test-results', 'database.types.generated.ts');
export const GEN_ARGS = Object.freeze([
  'gen',
  'types',
  '--lang',
  'typescript',
  '--schema',
  'public',
]);

/** Normalises line endings so the drift check is not tripped by a checkout's CRLF conversion. */
export const normalise = (text) => text.replace(/\r\n/g, '\n').replace(/\s+$/, '') + '\n';

/** Generated TypeScript from the CLI declares a Database type; anything else is refused. */
export function looksGenerated(text) {
  return /export type Json\b/.test(text) && /export type Database\b/.test(text);
}

function fail(message) {
  console.error(`gen-types: ${message}`);
  process.exit(1);
}

async function main() {
  const check = process.argv.includes('--check');
  const plan = prepareRun({ args: [...GEN_ARGS], env: process.env, root: ROOT });
  if (!plan.ok) fail(plan.reason);
  const out = createBoundedCollector(2 * 1024 * 1024);
  const code = await new Promise((done) => {
    const child = spawn(plan.bin, [...GEN_ARGS], {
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
  if (code !== 0) fail(`gen types failed (exit code ${code}); output not displayed.`);
  if (out.overflow) fail('generated types too large; not displayed.');
  const generated = normalise(out.text());
  if (!looksGenerated(generated))
    fail('the CLI output does not look like generated types; not written.');
  const path = join(ROOT, TYPES_FILE);
  if (check) {
    let committed = '';
    try {
      committed = normalise(readFileSync(path, 'utf8'));
    } catch {
      fail(`${TYPES_FILE} is missing; run npm run db:types and commit it.`);
    }
    if (committed !== generated) {
      // Kept for review: CI uploads it as an artifact, so the committed file can be refreshed from real
      // output (engine commands, and so db:types, run only on the CI runner).
      mkdirSync(join(ROOT, 'test-results'), { recursive: true });
      writeFileSync(join(ROOT, DRIFT_FILE), generated);
      fail(
        `${TYPES_FILE} differs from the local database (drift); the generated file is in ${DRIFT_FILE}. Review it and commit it as ${TYPES_FILE}.`,
      );
    }
    console.log(`gen-types: ${TYPES_FILE} matches the local database.`);
    return;
  }
  writeFileSync(path, generated);
  console.log(`gen-types: wrote ${TYPES_FILE}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
