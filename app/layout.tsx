import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { SITE } from '@/lib/site';
import '@/styles/fonts.css';
import '@/styles/tokens.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: SITE.landingTitle, template: `%s · ${SITE.name}` },
  description: SITE.description,
  openGraph: {
    type: 'website',
    siteName: SITE.name,
    title: SITE.landingTitle,
    description: SITE.description,
  },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// Fonts are self-hosted (styles/fonts.css, Phase 2 A1). Preload the Latin files used above the fold.
const PRELOAD_FONTS = ['/fonts/inter-latin.woff2', '/fonts/plus-jakarta-sans-latin.woff2'];

/**
 * Every page renders per request (K): the Content-Security-Policy nonce is fresh for each request (proxy.ts), and
 * Next.js can only put it on a page's scripts while rendering that page. Static pages would ship scripts without it.
 */
export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection();
  return (
    <html lang="en">
      <head>
        {PRELOAD_FONTS.map((href) => (
          <link key={href} rel="preload" href={href} as="font" type="font/woff2" crossOrigin="" />
        ))}
      </head>
      <body>{children}</body>
    </html>
  );
}
