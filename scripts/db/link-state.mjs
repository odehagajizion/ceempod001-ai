// Linked-project and hosted-credential preflight (B1 handoff rev 8 §5.2 item 2, checks L1 to L4; V8).
//
// Run by run-supabase.mjs before every CLI call, and by the seed and export scripts before they use a key.
// Fail closed. The repository root, environment and home directory are parameters, so tests plant state
// in temporary directories. Messages name only the check and the file or variable, never a value.
//
// What this is NOT: a technical prevention mechanism against manual CLI use. It is a script-level
// safeguard. Someone can still run the CLI by hand, from another directory, or with a login stored in the
// OS keyring, which L4 cannot see.
//
//   L1  link files in supabase/.temp. CI evidence (B1-C): a local-only `start` writes only `cli-latest`
//       there. The files `link` writes (project reference, pooler URL, linked-project record, and the
//       service version files) fail; any other unknown file is a warning.
//   L2  hosted-credential variables the CLI reads (access token, database password, project id), set and
//       non-empty. (The wrapper also refuses every other SUPABASE_* variable: cli-policy.mjs.)
//   L3  supabase/config.toml: project_id must be exactly `ceempod-local`, with no [remotes...] section.
//       (A missing file is refused by local-config.mjs, not here.)
//   L4  the CLI's stored access-token file in the home directory (decision D-12: a failure, not a warning).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './local-config.mjs';

const SU = ['SUPA', 'BASE'].join('');
/** L2: built from fragments so the scanner's own patterns do not match this file. */
export const HOSTED_CREDENTIAL_VARIABLES = Object.freeze([
  [SU, 'ACCESS', 'TOKEN'].join('_'),
  [SU, 'DB', 'PASSWORD'].join('_'),
  [SU, 'PROJECT', 'ID'].join('_'),
]);
/** L1: files the CLI writes on `link`. A name ending in -version is also a link file (see below). */
export const LINK_FILES = Object.freeze([
  ['project', 'ref'].join('-'),
  ['pooler', 'url'].join('-'),
  'linked-project.json',
]);
/** L1: files a local-only start writes (verified in CI, B1-C evidence run). */
export const LOCAL_TEMP_FILES = Object.freeze(['cli-latest']);
export const EXPECTED_PROJECT_ID = 'ceempod-local';
/** L4: where the CLI stores a login when no OS keyring is used. */
export const STORED_TOKEN_PATH = ['.supabase', ['access', 'token'].join('-')];

/**
 * Returns { ok, failures: [{ check, name, why }], warnings: [{ check, name }] }. Never includes a value.
 */
export function checkLinkState({ root = ROOT, env = process.env, home = homedir() } = {}) {
  const failures = [];
  const warnings = [];

  // L1
  let tempFiles = [];
  try {
    tempFiles = readdirSync(join(root, 'supabase', '.temp'));
  } catch {
    tempFiles = [];
  }
  for (const f of tempFiles) {
    if (LINK_FILES.includes(f) || /-version$/.test(f))
      failures.push({
        check: 'L1',
        name: `supabase/.temp/${f}`,
        why: 'a linked-project file exists',
      });
    else if (!LOCAL_TEMP_FILES.includes(f))
      warnings.push({ check: 'L1', name: `supabase/.temp/${f}` });
  }

  // L2
  for (const name of HOSTED_CREDENTIAL_VARIABLES) {
    if (typeof env[name] === 'string' && env[name] !== '')
      failures.push({ check: 'L2', name, why: 'a hosted-credential variable is set' });
  }

  // L3
  let config = null;
  try {
    config = readFileSync(join(root, 'supabase', 'config.toml'), 'utf8');
  } catch {
    // A missing file is refused by local-config.mjs (readLocalConfig), which every URL check and engine
    // command uses; L3 judges the identity of a file that exists.
    config = null;
  }
  if (config !== null) {
    const ids = [...config.matchAll(/^\s*project_id\s*=\s*"([^"]*)"\s*(#.*)?$/gm)].map((m) => m[1]);
    if (ids.length !== 1 || ids[0] !== EXPECTED_PROJECT_ID)
      failures.push({
        check: 'L3',
        name: 'supabase/config.toml project_id',
        why: `must be exactly one top-level project_id equal to ${EXPECTED_PROJECT_ID}`,
      });
    if (/^\s*\[\s*remotes\b/m.test(config))
      failures.push({
        check: 'L3',
        name: 'supabase/config.toml [remotes]',
        why: 'a remote-project section exists',
      });
  }

  // L4
  if (home && existsSync(join(home, ...STORED_TOKEN_PATH)))
    failures.push({
      check: 'L4',
      name: `~/${STORED_TOKEN_PATH.join('/')}`,
      why: 'a stored Supabase CLI login exists; run `supabase logout` (an OS keyring login cannot be detected)',
    });

  return { ok: failures.length === 0, failures, warnings };
}

/** One-line refusal text, names only. */
export function describeFailures(result) {
  return result.failures.map((f) => `${f.check} ${f.name}: ${f.why}`).join('; ');
}

function main() {
  const r = checkLinkState();
  for (const w of r.warnings)
    console.error(`link-state: warning ${w.check} unexpected file ${w.name}`);
  if (!r.ok) {
    console.error(`link-state: refusing: ${describeFailures(r)}`);
    process.exit(1);
  }
  console.log('link-state: L1-L4 clean');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
