import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { databaseBuildProblem } from './lib/auth/config';
import { LEGACY_REDIRECTS } from './lib/routes';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Phase 2 A2: Phase 1 placeholder paths moved to the five-destination structure. permanent: true => 308.
  async redirects() {
    return LEGACY_REDIRECTS.map((r) => ({ ...r, permanent: true }));
  },
  // Security headers. The Content-Security-Policy is per request (it carries a nonce), so it is set in proxy.ts
  // (lib/security/csp.ts). These are the same for every response (K release readiness).
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          // Camera and microphone: this site only, for voice notes and calls (the browser still asks the member).
          // No location or payment APIs are used anywhere in the app.
          {
            key: 'Permissions-Policy',
            value:
              'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()',
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          // Browsers ignore HSTS on plain http (local test servers), so this only takes effect over https.
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
        ],
      },
      {
        // Self-hosted font files never change in place (a new version must get a new file name).
        source: '/fonts/:file*.woff2',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
};

export default function config(phase: string): NextConfig {
  const problem = phase === PHASE_PRODUCTION_BUILD ? databaseBuildProblem() : null;
  if (problem) throw new Error(problem);
  return nextConfig;
}
