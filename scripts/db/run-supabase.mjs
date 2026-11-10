// Runs the pinned local Supabase CLI for the prescribed npm scripts (Phase 2 B1; hardened in Stage 3, R-1;
// after independent review, F-1 and F-5; output redesigned for N-1 to N-6).
//
// Before anything runs (scripts/db/cli-policy.mjs):
//   1. The arguments must match an explicit allowlist of local commands, flags and values. Unknown
//      commands, global flags, remote flags and unsafe combinations are refused. `db reset`, `test db` and
//      `gen types` are defined but not enabled.
//   2. Execution is refused if the environment contains variables that could redirect or authenticate the
//      CLI (SUPABASE_*, PG*, DATABASE_URL, a non-local DOCKER_HOST, DOCKER_CONTEXT, DOCKER_CONFIG and the
//      Docker TLS variables, Podman's CONTAINER_HOST/CONTAINER_CONNECTION/CONTAINERS_CONF*). Only names are
//      reported.
//   F-2: commands that reach the container engine (start, stop, status, db lint, and the inactive db reset,
//      test db, gen types) are disabled until positive local-engine verification exists. When enabled, they
//      are also refused while Docker or Podman configuration could select a remote engine (engine-context.mjs).
//   3. Execution is refused if a hosted project link file exists.
//   4. The platform CLI binary is located inside node_modules (no environment override). It must be the
//      reviewed CLI version (REVIEWED_CLI_VERSION), agree with package.json and report that version itself.
// The CLI then runs with an explicit environment allowlist (nothing else inherited), shell disabled,
// stdin closed (a hidden prompt cannot block) and telemetry opt-outs set.
//
// Output (scripts/db/output-safety.mjs): the CLI's own output is NEVER displayed. Only these are printed:
//   - fixed wrapper messages (start, finish, failure with its exit code);
//   - for `status`: the allowlisted service fields, each validated and rebuilt (statusSummary);
//   - for `migration new`: the names of new files in supabase/migrations that match the expected pattern;
//   - for `--version`: the version established by binary verification; for `--help`: the wrapper's help;
//   - fixed diagnostic hints (for example "Docker does not appear to be running"), never the matched text.
// Exit codes are documented in output-safety.mjs (EXIT, normalizeExit).
// This protects the npm scripts only: anyone can still run the CLI by hand.
//
// Usage: node scripts/db/run-supabase.mjs <supabase arguments...>
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT } from './local-config.mjs';
import { COMMANDS, prepareRun } from './cli-policy.mjs';
import {
  EXIT,
  createBoundedCollector,
  createOutputMonitor,
  lintSummary,
  normalizeExit,
  statusFailure,
  statusSummary,
  tapSummary,
} from './output-safety.mjs';

const MIGRATION_FILE = /^[0-9]{14}_[a-z0-9][a-z0-9_]{0,62}\.sql$/;

/** The arguments actually passed to the CLI: `status` is always run in JSON form for the safe summary. */
export function cliArgsFor(args) {
  return args.length === 1 && args[0] === 'status' ? ['status', '-o', 'json'] : [...args];
}

/** The display mode for a validated command. */
export function outputMode(args) {
  if (args.length === 1 && args[0] === 'status') return 'status';
  if (args[0] === 'migration' && args[1] === 'new') return 'migration';
  if (args[0] === 'test' && args[1] === 'db') return 'tap';
  if (args[0] === 'db' && args[1] === 'lint') return 'lint';
  return 'withheld';
}

/** The wrapper's own help text (the CLI's help is not displayed). */
export function wrapperHelp() {
  const active = Object.entries(COMMANDS)
    .filter(([, spec]) => spec.active)
    .map(([name]) => `  ${name}`);
  return [
    'run-supabase: local Supabase CLI wrapper. Allowed commands:',
    ...active,
    '  --version',
    'CLI output is not displayed; see scripts/db/run-supabase.mjs.',
  ].join('\n');
}

function listMigrations(cwd) {
  try {
    return new Set(readdirSync(join(cwd, 'supabase', 'migrations')));
  } catch {
    return new Set();
  }
}

const label = (args) => `db:${args[0] === 'migration' ? 'migration:new' : args.join(' ')}`;

/**
 * Runs `bin [...preArgs, ...cliArgsFor(args)]`. Writes only fixed or validated text to `out` and `err`.
 * Resolves to a documented exit code. `preArgs` exists for tests that use a stand-in CLI script;
 * `heartbeatMs` controls the "still running" notice.
 */
export function execute({
  bin,
  preArgs = [],
  args,
  env,
  cwd,
  out = process.stdout,
  err = process.stderr,
  heartbeatMs = 30000,
}) {
  const mode = outputMode(args);
  const name = label(args);
  const before = mode === 'migration' ? listMigrations(cwd) : null;
  const started = Date.now();
  return new Promise((resolveCode) => {
    let settled = false;
    const finish = (code) => {
      if (settled) return;
      settled = true;
      resolveCode(code);
    };
    const launchFailed = (e) => {
      err.write(
        `${name}: the CLI could not be started (${e && typeof e.code === 'string' ? e.code : 'error'}).\n`,
      );
      finish(EXIT.LAUNCH_FAILED);
    };

    let child;
    try {
      child = spawn(bin, [...preArgs, ...cliArgsFor(args)], {
        cwd,
        env,
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      launchFailed(e);
      return;
    }

    // status and lint parse stdout (JSON); tap filters both streams line by line. Others are only counted.
    const stdoutStatus =
      mode === 'status' || mode === 'lint' || mode === 'tap' ? createBoundedCollector() : null;
    const stderrTap = mode === 'tap' ? createBoundedCollector() : null;
    const stdoutMonitor = createOutputMonitor();
    const stderrMonitor = createOutputMonitor();
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (c) => (stdoutStatus ? stdoutStatus.push(c) : stdoutMonitor.push(c)));
    child.stderr.on('data', (c) =>
      stderrTap ? (stderrTap.push(c), stderrMonitor.push(c)) : stderrMonitor.push(c),
    );

    if (mode === 'withheld' && args[0] === 'start')
      err.write(
        `${name}: starting the local stack. CLI output is not displayed (it includes local keys); use npm run db:status for service URLs.\n`,
      );
    const timer =
      heartbeatMs > 0
        ? setInterval(
            () =>
              err.write(
                `${name}: still running (${Math.round((Date.now() - started) / 1000)}s).\n`,
              ),
            heartbeatMs,
          )
        : null;

    let launchError = false;
    child.on('error', (e) => {
      launchError = true;
      if (timer) clearInterval(timer);
      // A launch failure may not be followed by 'close'; settle here with the documented code.
      launchFailed(e);
    });
    child.on('close', (code, signal) => {
      if (timer) clearInterval(timer);
      if (settled) return;
      let exit = normalizeExit({ code, signal, launchError });
      const hints = [...stderrMonitor.hints(), ...stdoutMonitor.hints()];
      if (mode === 'tap') {
        // Test results are shown whether the tests passed or failed; only TAP-shaped lines are printed.
        const tap = tapSummary(`${stdoutStatus.text()}
${stderrTap.text()}`);
        for (const line of tap.lines)
          out.write(`${line}
`);
        out.write(
          `${name}: ${tap.shown} result line(s) shown; ${tap.hidden} other line(s) not displayed${stdoutStatus.overflow || stderrTap.overflow ? ' (output truncated)' : ''}.
`,
        );
        if (exit === EXIT.OK)
          out.write(`${name}: done.
`);
      } else if (mode === 'lint' && (exit === EXIT.OK || exit === 1)) {
        const lint = stdoutStatus.overflow ? lintSummary('{') : lintSummary(stdoutStatus.text());
        for (const line of lint.lines)
          (lint.ok ? out : err).write(`${name}: ${line}
`);
        if (exit === EXIT.OK && !lint.ok) exit = EXIT.OUTPUT_WITHHELD;
        if (exit === EXIT.OK)
          out.write(`${name}: done.
`);
      } else if (mode === 'status' && exit === EXIT.OK) {
        const summary = stdoutStatus.overflow
          ? statusFailure('too-large')
          : statusSummary(stdoutStatus.text());
        (summary.ok ? out : err).write(summary.lines.join('\n') + '\n');
        if (!summary.ok) exit = EXIT.OUTPUT_WITHHELD;
      } else if (mode === 'migration' && exit === EXIT.OK) {
        const created = [...listMigrations(cwd)].filter((f) => !before.has(f));
        const named = created.filter((f) => MIGRATION_FILE.test(f));
        for (const f of named) out.write(`${name}: created supabase/migrations/${f}\n`);
        if (created.length > named.length)
          out.write(
            `${name}: ${created.length - named.length} other new file(s), names not shown.\n`,
          );
        if (created.length === 0)
          out.write(`${name}: the CLI reported success but no new file was found.\n`);
      } else if (exit === EXIT.OK) {
        out.write(`${name}: done.\n`);
      }
      if (exit !== EXIT.OK) {
        err.write(
          `${name}: failed (exit code ${exit}). CLI output is not displayed (${stdoutMonitor.bytes + (stdoutStatus ? stdoutStatus.bytes : 0)} bytes on stdout, ${stderrMonitor.bytes} on stderr).\n`,
        );
      }
      for (const h of hints) err.write(`${name}: hint: ${h}\n`);
      finish(exit);
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const plan = prepareRun({ args, env: process.env, root: ROOT });
  if (!plan.ok) {
    console.error(`run-supabase: ${plan.reason}`);
    process.exit(EXIT.REFUSED);
  }
  if (args.length === 1 && args[0] === '--version') {
    console.log(plan.version);
    return;
  }
  if (args.length === 1 && args[0] === '--help') {
    console.log(wrapperHelp());
    return;
  }
  process.exitCode = await execute({ bin: plan.bin, args, env: plan.childEnv, cwd: ROOT });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
