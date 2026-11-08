import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SITE } from '@/lib/site';
import '@/styles/fonts.css';
import '@/styles/tokens.css';

export const metadata: Metadata = {
  title: { default: SITE.landingTitle, template: `%s · ${SITE.name}` },
  description: SITE.description,
  icons: { icon: { url: '/assets/favicon.svg', type: 'image/svg+xml' } },
  openGraph: { type: 'website', siteName: SITE.name, title: SITE.landingTitle, description: SITE.description },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

// Fonts are self-hosted (styles/fonts.css, Phase 2 A1). Preload the Latin files used above the fold.
const PRELOAD_FONTS = ['/fonts/inter-latin.woff2', '/fonts/plus-jakarta-sans-latin.woff2'];

export default function RootLayout({ children }: { children: ReactNode }) {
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
