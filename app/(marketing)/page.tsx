import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { LandingPage } from '@/features/marketing/landing/LandingPage';
import { ORGANISATION_JSON_LD, SITE } from '@/lib/site';

// No openGraph here: a page's own block would replace the whole inherited one, share image included (app/layout.tsx).
export const metadata: Metadata = {
  title: { absolute: SITE.landingTitle },
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  // The proxy puts the Content-Security-Policy on the request (proxy.ts); every script tag carries its nonce.
  const csp = (await headers()).get('content-security-policy');
  const nonce = /'nonce-([^']+)'/.exec(csp ?? '')?.[1];
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANISATION_JSON_LD).replace(/</g, '\\u003c') }}
      />
      <LandingPage />
    </>
  );
}
