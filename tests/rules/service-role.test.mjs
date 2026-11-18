// Proves the service-role containment rules fail and pass where they should (handoff rev 3 §6.5).
// Run: npm run test:rules (Node's test runner; ESLint's Node API, no new dependency).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const eslint = new ESLint({ cwd: root });

// Built from fragments so this file itself never contains the identifier in a way that matters.
const KEY = ['SUPABASE', 'SERVICE', 'ROLE', 'KEY'].join('_');
const keyCode = `export const k = process.env.${KEY};\n`;
const keyStringCode = `export const k = process.env['${KEY}'];\n`;
const adminImport = `import { admin } from '@/lib/supabase/admin';\nexport const a = admin;\n`;
const relAdminImport = `import { admin } from '../../lib/supabase/admin';\nexport const a = admin;\n`;
const ordinary = `export function add(a, b) { return a + b; }\n`;

async function ruleIds(code, file) {
  const [result] = await eslint.lintText(code, { filePath: join(root, file) });
  return result.messages.map((m) => m.ruleId);
}

const FLAGGED_PATHS = [
  'app/(app)/home/page.tsx',
  'components/x.tsx',
  'features/x/server/y.ts',
  'lib/z.ts',
  'scripts/other.mjs',
  'jobs/send.mjs',
  'scripts/db/assert-local.mjs',
];

for (const file of FLAGGED_PATHS) {
  test(`key identifier is flagged in ${file}`, async () => {
    assert.ok((await ruleIds(keyCode, file)).includes('no-restricted-syntax'));
  });
  test(`key as a string is flagged in ${file}`, async () => {
    assert.ok((await ruleIds(keyStringCode, file)).includes('no-restricted-syntax'));
  });
  test(`admin import is flagged in ${file}`, async () => {
    assert.ok((await ruleIds(adminImport, file)).includes('no-restricted-imports'));
  });
}

test('relative admin import is flagged', async () => {
  assert.ok(
    (await ruleIds(relAdminImport, 'features/x/server/y.ts')).includes('no-restricted-imports'),
  );
});

for (const file of ['scripts/db/seed-test-users.mjs', 'scripts/db/export-local-env.mjs']) {
  test(`key identifier is allowed in the named exception ${file}`, async () => {
    assert.ok(!(await ruleIds(keyCode, file)).includes('no-restricted-syntax'));
  });
  test(`admin import is still flagged in the named exception ${file}`, async () => {
    assert.ok((await ruleIds(adminImport, file)).includes('no-restricted-imports'));
  });
}

test('the exception is by exact path, not by folder', async () => {
  assert.ok(
    (await ruleIds(keyCode, 'scripts/db/seed-test-users-copy.mjs')).includes(
      'no-restricted-syntax',
    ),
  );
});

test('ordinary app code passes', async () => {
  for (const file of ['app/(app)/home/page.tsx', 'lib/z.ts', 'scripts/db/x.mjs']) {
    const ids = await ruleIds(ordinary, file);
    assert.ok(
      !ids.includes('no-restricted-syntax') && !ids.includes('no-restricted-imports'),
      `${file}: ${ids.join(',')}`,
    );
  }
});

// ---------------------------------------------------------------------------------------------------
// Stage 3 (R-4): assembled text, dynamic modules, process.env in application code, documented limits.
// ---------------------------------------------------------------------------------------------------
const S1 = ['SERV', 'ICE'].join('');
const S2 = ['RO', 'LE'].join('');
const ADMIN = ['@/lib/supa', 'base/admin'].join('');
const has = async (code, file, id) => (await ruleIds(code, file)).includes(id);
const anyRestricted = async (code, file) => {
  const ids = await ruleIds(code, file);
  return ids.some(
    (i) => i === 'no-restricted-syntax' || i === 'ceempod/no-restricted-static-string',
  );
};

const ASSEMBLED = {
  'plus concatenation': `export const k = '${S1}_' + '${S2}';\n`,
  'array join': `export const k = ['${S1}', '${S2}'].join('_');\n`,
  'concat call': `export const k = '${S1}_'.concat('${S2}');\n`,
  'template with known parts': `const a = '${S1}';\nexport const k = \`\${a}_${S2}\`;\n`,
  'const variables joined': `const a = '${S1}';\nconst b = '_${S2}';\nexport const k = a + b;\n`,
  'computed env name assembled': `export const k = process.env['SUPABASE_' + '${S1}_${S2}_KEY'];\n`,
};
for (const [name, code] of Object.entries(ASSEMBLED)) {
  test(`assembled text is flagged: ${name}`, async () => {
    assert.ok(await has(code, 'lib/z.ts', 'ceempod/no-restricted-static-string'), name);
    assert.ok(await has(code, 'scripts/other.mjs', 'ceempod/no-restricted-static-string'), name);
  });
}
test('lowercase and camelCase spellings are flagged', async () => {
  for (const code of [
    `export const r = '${S1.toLowerCase()}_${S2.toLowerCase()}';\n`,
    `export const ${S1.toLowerCase()}${S2[0]}${S2.slice(1).toLowerCase()} = 1;\n`,
  ])
    assert.ok(await anyRestricted(code, 'lib/z.ts'), code);
});
test('assembled text is allowed only in the two named exception files', async () => {
  const code = ASSEMBLED['array join'];
  assert.ok(
    !(await has(code, 'scripts/db/seed-test-users.mjs', 'ceempod/no-restricted-static-string')),
  );
  assert.ok(
    await has(code, 'scripts/db/seed-test-users-copy.mjs', 'ceempod/no-restricted-static-string'),
  );
});
test('unrelated assembled text passes', async () => {
  assert.ok(!(await anyRestricted(`export const k = ['a', 'b'].join('_') + 'c';\n`, 'lib/z.ts')));
});

const MODULE_FORMS = {
  'dynamic import literal': `export const m = () => import('${ADMIN}');\n`,
  'dynamic import template': `export const m = () => import(\`${ADMIN}\`);\n`,
  'dynamic import concatenated': `export const m = () => import('@/lib/supa' + 'base/admin');\n`,
  'require literal': `const m = require('${ADMIN}');\nexport { m };\n`,
  're-export': `export * from '${ADMIN}';\n`,
  'relative require': `const m = require('../../lib/supa' + 'base/admin.ts');\nexport { m };\n`,
};
for (const [name, code] of Object.entries(MODULE_FORMS)) {
  test(`admin module is flagged everywhere: ${name}`, async () => {
    for (const file of ['lib/z.ts', 'scripts/other.mjs', 'scripts/db/seed-test-users.mjs'])
      assert.ok(await has(code, file, 'ceempod/no-restricted-module'), `${name} in ${file}`);
  });
}

const TOOLING_FORMS = [
  `import { assertLocal } from '../../scripts/db/assert-local.mjs';\nexport const a = assertLocal;\n`,
  `import x from '@/scripts/db/local-config.mjs';\nexport const a = x;\n`,
  `export const m = () => import('../scripts/' + 'db/run-supabase.mjs');\n`,
  `const m = require('../../scripts/db/cli-policy.mjs');\nexport { m };\n`,
];
test('application code cannot import database tooling (static, dynamic, require, assembled)', async () => {
  for (const code of TOOLING_FORMS)
    for (const file of [
      'app/(app)/home/page.tsx',
      'components/x.tsx',
      'features/x/y.ts',
      'lib/z.ts',
      'proxy.ts',
    ])
      assert.ok(await has(code, file, 'ceempod/no-restricted-module'), `${file}: ${code}`);
});
test('tooling may import tooling', async () => {
  assert.ok(
    !(await has(
      TOOLING_FORMS[0],
      'scripts/db/seed-test-users.mjs',
      'ceempod/no-restricted-module',
    )),
  );
});
test('application code must use known module specifiers for import() and require()', async () => {
  for (const code of [
    `export const m = (n) => import(n);\n`,
    `export const m = (n) => import(\`./\${n}\`);\n`,
    `export const m = (n) => require(n);\n`,
  ])
    assert.ok(await has(code, 'lib/z.ts', 'ceempod/no-restricted-module'), code);
  assert.ok(
    !(await has(
      `export const m = () => import('./x');\n`,
      'lib/z.ts',
      'ceempod/no-restricted-module',
    )),
  );
});

const ENV_FLAGGED = {
  'computed variable name': `export const f = (n) => process.env[n];\n`,
  'computed template name': `export const f = (n) => process.env[\`NEXT_\${n}\`];\n`,
  spread: `export const e = { ...process.env };\n`,
  'Object.entries': `export const e = Object.entries(process.env);\n`,
  'Object.keys': `export const e = Object.keys(process.env);\n`,
  'JSON.stringify': `export const e = JSON.stringify(process.env);\n`,
  'alias of env': `const e = process.env;\nexport const x = e.NODE_ENV;\n`,
  destructuring: `const { NODE_ENV } = process.env;\nexport const x = NODE_ENV;\n`,
  'for-in': `export function f() { for (const k in process.env) console.log(k); }\n`,
  'passed as argument': `export const f = (g) => g(process.env);\n`,
  'alias of process': `const p = process;\nexport const x = p.env.NODE_ENV;\n`,
  'destructured process': `const { env } = process;\nexport const x = env.NODE_ENV;\n`,
  'globalThis.process': `export const x = globalThis.process.env.NODE_ENV;\n`,
  "import 'node:process'": `import p from 'node:process';\nexport const x = p.env.NODE_ENV;\n`,
  "require('process')": `const p = require('process');\nexport const x = p.env.NODE_ENV;\n`,
};
for (const [name, code] of Object.entries(ENV_FLAGGED)) {
  test(`application code: dynamic or bulk process.env is flagged: ${name}`, async () => {
    for (const file of [
      'app/(app)/home/page.tsx',
      'components/x.tsx',
      'features/x/y.ts',
      'lib/z.ts',
      'proxy.ts',
    ])
      assert.ok(await has(code, file, 'ceempod/no-dynamic-env'), `${name} in ${file}`);
  });
}
test('application code: fixed-name process.env reads pass', async () => {
  for (const code of [
    `export const x = process.env.NODE_ENV;\n`,
    `export const x = process.env['NEXT_PUBLIC_SITE_URL'];\n`,
    `export const x = process.env.NEXT_PUBLIC_A ?? 'b';\n`,
    `export const c = process.cwd;\n`,
  ])
    assert.ok(!(await has(code, 'lib/z.ts', 'ceempod/no-dynamic-env')), code);
});
test('the process.env rule applies to application code only (tooling may use the environment)', async () => {
  for (const file of ['scripts/db/run-supabase.mjs', 'scripts/other.mjs', 'next.config.ts'])
    assert.ok(!(await has(ENV_FLAGGED.spread, file, 'ceempod/no-dynamic-env')), file);
});

// Documented limits: values only known at run time cannot be evaluated statically.
test('documented limit: text built at run time is not detected', async () => {
  const code = `const parts = ['${S1}', '${S2}'];\nexport const k = parts.join('_');\n`;
  const fn = `const up = (s) => s.toUpperCase();\nexport const k = up('${S1.toLowerCase()}') + '_' + up('${S2.toLowerCase()}');\n`;
  assert.ok(!(await has(code, 'lib/z.ts', 'ceempod/no-restricted-static-string')));
  assert.ok(!(await has(fn, 'lib/z.ts', 'ceempod/no-restricted-static-string')));
});
test('documented limit: a tooling import through a run-time value is caught only by requireStatic', async () => {
  const code = `const base = ['..', 'scripts'];\nexport const m = () => import(base.join('/') + '/db/x.mjs');\n`;
  assert.ok(await has(code, 'lib/z.ts', 'ceempod/no-restricted-module'));
  assert.ok(!(await has(code, 'scripts/other.mjs', 'ceempod/no-restricted-module')));
});
