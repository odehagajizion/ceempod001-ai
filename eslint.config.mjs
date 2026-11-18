import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';
import ceempod from './scripts/lint/ceempod-plugin.mjs';

// Built from fragments so this file does not trip its own rule.
// Stage 3 (R-4): matched case-insensitively, with or without the underscore (SERVICE_ROLE, service_role, serviceRole).
const SR = ['SERVICE', '_?', 'ROLE'].join('');
const SR_MESSAGE =
  'Service-role key: only the two B1 tooling scripts may reference it (scripts/db/seed-test-users.mjs, scripts/db/export-local-env.mjs).';
const ADMIN_MESSAGE =
  'Privileged (service-role) client: no location is approved yet. A later batch decides where it may live.';
const TOOLING_MESSAGE =
  'Database tooling (scripts/db) is for local development only and must not be imported by application code.';

// Module groups for ceempod/no-restricted-module (static imports, re-exports, import() and require()).
const ADMIN_GROUP = {
  patterns: [{ source: '(^|/)supabase/admin(\\.[A-Za-z0-9]+)?$' }],
  message: ADMIN_MESSAGE,
};
const TOOLING_GROUP = {
  patterns: [{ source: '(^|/)scripts/db(/|$)' }, { source: '^@/scripts(/|$)' }],
  message: TOOLING_MESSAGE,
};

// Application code: everything that can be bundled into the Next.js app.
const APP_FILES = [
  'app/**',
  'components/**',
  'features/**',
  'lib/**',
  'proxy.ts',
  'middleware.ts',
  'instrumentation.ts',
  'instrumentation-client.ts',
];

const config = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      // Landing copy was migrated verbatim (apostrophes and quotes as written); escaping it adds noise only.
      'react/no-unescaped-entities': 'off',
    },
  },
  // Phase 2 B1 (handoff rev 3 §6.5): service-role containment.
  // The reserved privileged-client module `lib/supabase/admin.ts` does not exist yet; importing it is
  // flagged everywhere. No folder is pre-approved for privileged clients.
  {
    plugins: { ceempod },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: '@/lib/supabase/admin', message: ADMIN_MESSAGE }],
          patterns: [
            { group: ['**/supabase/admin', '**/supabase/admin.*'], message: ADMIN_MESSAGE },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: `Identifier[name=/${SR}/i]`, message: SR_MESSAGE },
        { selector: `Literal[value=/${SR}/i]`, message: SR_MESSAGE },
        { selector: `TemplateElement[value.raw=/${SR}/i]`, message: SR_MESSAGE },
      ],
      // Stage 3 (R-4): the same text assembled by concatenation, join, concat, templates or const variables.
      'ceempod/no-restricted-static-string': [
        'error',
        { patterns: [{ source: SR, flags: 'i' }], message: SR_MESSAGE },
      ],
      // Stage 3 (R-4): the admin module through import(), require() and assembled specifiers too.
      'ceempod/no-restricted-module': ['error', { groups: [ADMIN_GROUP] }],
    },
  },
  // Stage 3 (R-4, Decision 3): application code. Only process.env.NAME with a fixed name; no database
  // tooling imports; module specifiers must be known when the file is read.
  {
    files: APP_FILES,
    rules: {
      'ceempod/no-dynamic-env': 'error',
      'ceempod/no-restricted-module': [
        'error',
        { groups: [ADMIN_GROUP, TOOLING_GROUP], requireStatic: true },
      ],
    },
  },
  // The one narrow exception: two exact file paths (not a folder). Both call assert-local before using the key.
  // This config file assembles the pattern from fragments, so the assembled-text rule is off here only.
  {
    files: ['scripts/db/seed-test-users.mjs', 'scripts/db/export-local-env.mjs'],
    rules: { 'no-restricted-syntax': 'off', 'ceempod/no-restricted-static-string': 'off' },
  },
  {
    files: ['eslint.config.mjs'],
    rules: { 'ceempod/no-restricted-static-string': 'off' },
  },
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      'legacy/**',
      'tests/**',
      'next-env.d.ts',
      'lib/supabase/database.types.ts',
    ],
  },
];

export default config;
