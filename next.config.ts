import type { NextConfig } from 'next';
import { LEGACY_REDIRECTS } from './lib/routes';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Phase 2 A2: Phase 1 placeholder paths moved to the five-destination structure. permanent: true => 308.
  async redirects() {
    return LEGACY_REDIRECTS.map((r) => ({ ...r, permanent: true }));
  },
  // Basic security headers. A Content-Security-Policy is deferred until auth and third-party
  // services are known (readiness plan R-17), so it can be written once against the real origins.
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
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

export default nextConfig;
