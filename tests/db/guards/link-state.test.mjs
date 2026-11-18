// V8 (B1 handoff rev 8 §6.4): the link-state preflight, L1 to L4, against temporary directories and a
// parameterised environment and home directory, never the real ones. Every case also checks that the
// output names only the check and the file or variable, never a value.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import {
  EXPECTED_PROJECT_ID,
  HOSTED_CREDENTIAL_VARIABLES,
  STORED_TOKEN_PATH,
  checkLinkState,
  describeFailures,
} from '../../../scripts/db/link-state.mjs';
import { prepareRun } from '../../../scripts/db/cli-policy.mjs';

const VALUE = 'LEAK_MARKER_V8_value';
const temp = () => mkdtempSync(join(tmpdir(), 'ceempod-v8-'));
const repo = (configText = `project_id = "${EXPECTED_PROJECT_ID}"\n`) => {
  const root = temp();
  mkdirSync(join(root, 'supabase', '.temp'), { recursive: true });
  writeFileSync(join(root, 'supabase', 'config.toml'), configText);
  return root;
};
const run = (opts) => {
  const r = checkLinkState({ env: {}, home: temp(), ...opts });
  const text = describeFailures(r) + JSON.stringify(r);
  expect(text).not.toContain(VALUE);
  return r;
};
const checks = (r) => r.failures.map((f) => f.check);

describe('V8 link-state: passes when clean', () => {
  test('a clean repository, empty environment and empty home', () => {
    const r = run({ root: repo() });
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
  });
  test('the file a local-only start writes (cli-latest) is neither a failure nor a warning', () => {
    const root = repo();
    writeFileSync(join(root, 'supabase', '.temp', 'cli-latest'), VALUE);
    const r = run({ root });
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([]);
  });
});

describe('V8 L1: link files', () => {
  for (const f of [
    ['project', 'ref'].join('-'),
    ['pooler', 'url'].join('-'),
    'linked-project.json',
    'postgres-version',
    'gotrue-version',
  ]) {
    test(`supabase/.temp/${f} fails`, () => {
      const root = repo();
      writeFileSync(join(root, 'supabase', '.temp', f), VALUE);
      const r = run({ root });
      expect(r.ok).toBe(false);
      expect(checks(r)).toEqual(['L1']);
      expect(describeFailures(r)).toContain(`supabase/.temp/${f}`);
    });
  }
  test('an unknown file is a warning, not a failure', () => {
    const root = repo();
    writeFileSync(join(root, 'supabase', '.temp', 'something-else'), VALUE);
    const r = run({ root });
    expect(r.ok).toBe(true);
    expect(r.warnings).toEqual([{ check: 'L1', name: 'supabase/.temp/something-else' }]);
  });
});

describe('V8 L2: hosted credentials in the environment', () => {
  for (const name of HOSTED_CREDENTIAL_VARIABLES) {
    test(`${name} set on its own fails, naming the variable only`, () => {
      const r = run({ root: repo(), env: { [name]: VALUE } });
      expect(checks(r)).toEqual(['L2']);
      expect(describeFailures(r)).toContain(name);
    });
    test(`${name} set but empty passes`, () => {
      expect(run({ root: repo(), env: { [name]: '' } }).ok).toBe(true);
    });
  }
});

describe('V8 L3: config identity', () => {
  test('a different project_id fails', () => {
    const r = run({ root: repo(`project_id = "${VALUE}"\n`) });
    expect(checks(r)).toEqual(['L3']);
  });
  test('a second project_id fails', () => {
    const r = run({
      root: repo(`project_id = "${EXPECTED_PROJECT_ID}"\nproject_id = "${VALUE}"\n`),
    });
    expect(checks(r)).toEqual(['L3']);
  });
  test('a remote-project section fails', () => {
    const r = run({
      root: repo(
        `project_id = "${EXPECTED_PROJECT_ID}"\n[remotes.staging]\nproject_id = "${VALUE}"\n`,
      ),
    });
    expect(checks(r)).toContain('L3');
    expect(describeFailures(r)).toContain('[remotes]');
  });
  test('the repository config passes', () => {
    expect(checkLinkState({ env: {}, home: temp() }).ok).toBe(true);
  });
});

describe('V8 L4: stored CLI login (D-12: a failure)', () => {
  test('a stored token file in the home directory fails', () => {
    const home = temp();
    mkdirSync(join(home, STORED_TOKEN_PATH[0]));
    writeFileSync(join(home, ...STORED_TOKEN_PATH), VALUE);
    const r = run({ root: repo(), home });
    expect(checks(r)).toEqual(['L4']);
  });
});

describe('V8: the wrapper refuses on link state, naming no value', () => {
  test('a stored login refuses even the version command', () => {
    const home = temp();
    mkdirSync(join(home, STORED_TOKEN_PATH[0]));
    writeFileSync(join(home, ...STORED_TOKEN_PATH), VALUE);
    const r = prepareRun({
      args: ['--version'],
      env: { PATH: process.env.PATH },
      root: repo(),
      home,
      runVersion: false,
    });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/link-state: L4/);
    expect(r.reason).not.toContain(VALUE);
  });
});
