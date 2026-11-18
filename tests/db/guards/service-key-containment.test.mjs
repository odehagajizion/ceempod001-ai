// V3 (B1 handoff rev 8 §6.4): the service-role value exists in test code only inside tests/db/api/setup.mjs,
// which never exports it, and in scripts only in the two exact-path tooling scripts. No database needed.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, test } from 'vitest';
import { ROOT } from '../../../scripts/db/local-config.mjs';

const NAME = ['CEEMPOD', 'LOCAL', 'SERVICE', 'ROLE', 'KEY'].join('_');
const ALLOWED = new Set([
  'scripts/db/export-local-env.mjs',
  'scripts/db/seed-test-users.mjs',
  'tests/db/api/setup.mjs',
  // Asserts the export mapping (V6); holds no key.
  'tests/db/guards/export-local-env.test.mjs',
]);
const SKIP = new Set(['node_modules', '.next', '.git', 'legacy', 'test-results', 'docs']);
const EXT = /\.(mjs|cjs|js|ts|tsx|jsx|json|yml|yaml)$/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) walk(p, out);
    else if (EXT.test(name)) out.push(relative(ROOT, p).split(sep).join('/'));
  }
  return out;
}

describe('V3 service-key containment', () => {
  test('only the allowed files name the local service-key variable', () => {
    const offenders = walk(ROOT).filter(
      (f) => !ALLOWED.has(f) && readFileSync(join(ROOT, f), 'utf8').includes(NAME),
    );
    expect(offenders).toEqual([]);
  });
  test('the test setup never exports the service key', () => {
    const src = readFileSync(join(ROOT, 'tests/db/api/setup.mjs'), 'utf8');
    expect(src).toMatch(/^const serviceRoleKey = /m);
    expect(src).not.toMatch(
      /export\s+(const|let|var)\s+serviceRoleKey|export\s*\{[^}]*serviceRoleKey/,
    );
  });
});
