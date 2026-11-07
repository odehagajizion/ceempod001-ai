import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const config = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      // Landing copy was migrated verbatim (apostrophes and quotes as written); escaping it adds noise only.
      'react/no-unescaped-entities': 'off',
    },
  },
  { ignores: ['.next/**', 'node_modules/**', 'legacy/**', 'tests/**', 'next-env.d.ts'] },
];

export default config;
