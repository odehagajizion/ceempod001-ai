// V5: the hosted-reference scanner, plus the npm-script CLI wrapper (handoff rev 3 §5.2). No database needed.
// Every case runs in a temporary directory created in the OS temp folder, never inside the repository.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { scan } from '../../../scripts/db/check-no-hosted.mjs';
import { ROOT } from '../../../scripts/db/local-config.mjs';
import { samples } from '../helpers/hosted-samples.mjs';

const dirs = [];
function tempRepo(files = {}) {
  const d = mkdtempSync(join(tmpdir(), 'ceempod-guard-'));
  dirs.push(d);
  for (const [rel, content] of Object.entries(files)) {
    mkdirSync(dirname(join(d, rel)), { recursive: true });
    writeFileSync(join(d, rel), content);
  }
  return d;
}
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

const patternsIn = (root) => scan(root).findings.map((f) => f.pattern);

describe('scanner', { timeout: 60000 }, () => {
  test('(1) a clean directory passes', () => {
    const r = scan(
      tempRepo({ 'scripts/ok.mjs': 'export const x = 1;\n', 'package.json': '{"name":"x"}\n' }),
    );
    expect(r.findings).toEqual([]);
    expect(r.linkState).toBe(false);
  });

  const planted = [
    ['cli-link-command', samples.linkCommand()],
    ['cli-login-command', samples.loginCommand()],
    ['cli-db-push-command', samples.dbPushCommand()],
    ['cli-linked-flag', samples.linkedFlag()],
    ['cli-db-url-flag', samples.dbUrlFlag()],
    ['cli-remote-flag', samples.remoteFlag()],
    ['hosted-domain', samples.hostedApiUrl()],
    ['hosted-dashboard', samples.dashboardUrl()],
    ['access-token-variable', samples.accessTokenVar()],
    ['db-password-variable', samples.dbPasswordVar()],
    ['project-reference', samples.projectRefFlag()],
    ['project-reference', samples.projectIdKey()],
  ];
  for (const [name, text] of planted) {
    test(`(2) planted ${name} fails`, () => {
      expect(patternsIn(tempRepo({ 'scripts/planted.mjs': `// ${text}\n` }))).toContain(name);
    });
  }

  test('(2) workflow secrets other than GITHUB_TOKEN fail; GITHUB_TOKEN passes', () => {
    expect(
      patternsIn(tempRepo({ '.github/workflows/ci.yml': `${samples.workflowSecret()}\n` })),
    ).toContain('workflow-secret-other-than-github-token');
    expect(
      patternsIn(tempRepo({ '.github/workflows/ci.yml': `${samples.workflowSupabaseSecret()}\n` })),
    ).toContain('secret-named-for-supabase');
    expect(
      patternsIn(tempRepo({ '.github/workflows/ci.yml': `${samples.workflowGithubToken()}\n` })),
    ).toEqual([]);
  });

  test('(3) link state file fails', () => {
    const root = tempRepo({ 'scripts/ok.mjs': 'x\n' });
    mkdirSync(join(root, 'supabase', '.temp'), { recursive: true });
    writeFileSync(
      join(root, 'supabase', '.temp', ['project', '-ref'].join('')),
      'abcdefghijklmnopqrst',
    );
    expect(scan(root).linkState).toBe(true);
  });

  test('(4) a bare 20-letter lowercase string without hosted context passes', () => {
    expect(
      patternsIn(tempRepo({ 'scripts/hash.mjs': `// ${samples.bareTwentyLetters()}\n` })),
    ).toEqual([]);
  });

  test('(5) the scanner, its patterns, the wrapper and the test helper pass when scanned', () => {
    const root = tempRepo();
    for (const rel of [
      'scripts/db/check-no-hosted.mjs',
      'scripts/db/hosted-patterns.mjs',
      'scripts/db/run-supabase.mjs',
      'scripts/db/cli-policy.mjs',
      'tests/db/guards/run-supabase.test.mjs',
      'tests/db/guards/check-no-hosted-coverage.test.mjs',
      'scripts/db/assert-local.mjs',
      'tests/db/helpers/hosted-samples.mjs',
      'tests/db/guards/check-no-hosted.test.mjs',
      'eslint.config.mjs',
    ]) {
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      copyFileSync(join(ROOT, rel), join(root, rel));
    }
    expect(scan(root).findings).toEqual([]);
  });

  test('(6) excluded paths are not scanned', () => {
    const root = tempRepo({
      'docs/plan.md': `${samples.linkCommand()}\n`,
      'notes.md': `${samples.hostedApiUrl()}\n`,
      'legacy/x.mjs': `${samples.hostedApiUrl()}\n`,
    });
    expect(scan(root).findings).toEqual([]);
  });

  test('(7) failure output names file, line and pattern but never the matched text', () => {
    const secretish = samples.accessTokenVar();
    const root = tempRepo({ 'scripts/leak.mjs': `const a = 1;\n// ${secretish}\n` });
    const r = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts', 'db', 'check-no-hosted.mjs'), '--root', root],
      { encoding: 'utf8' },
    );
    expect(r.status).toBe(1);
    const out = r.stdout + r.stderr;
    expect(out).toContain('scripts/leak.mjs:2');
    expect(out).toContain('access-token-variable');
    expect(out).not.toContain(secretish);
  });

  test('the real repository passes', () => {
    const r = scan(ROOT);
    expect(r.findings).toEqual([]);
    expect(r.linkState).toBe(false);
    expect(r.files.length).toBeGreaterThan(50);
  });
});
