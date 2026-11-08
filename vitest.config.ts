import { defineConfig } from 'vitest/config';

// Phase 2 B1: Vitest is used only for database tooling tests (handoff rev 3 §6.4 Layer 2).
// - tests/db/guards: guard tests (V4, V5, wrapper); no database needed.
// - tests/db/api: API-level checks against the local stack (V1–V3, V6, V7); need Docker and `db:reset`.
// Site tests stay on Node's test runner (tests/unit) and Playwright (tests/*.mjs).
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'db',
          include: ['tests/db/**/*.test.mjs'],
          environment: 'node',
        },
      },
    ],
  },
});
