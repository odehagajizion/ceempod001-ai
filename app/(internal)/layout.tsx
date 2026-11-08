import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { LiveRegionProvider } from '@/components/ui/LiveRegion';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Internal reference pages (design system). Not linked from the site. */
export default function InternalLayout({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--cp-bg)' }}>
      <a className="cp-skip-link" href="#main">Skip to main content</a>
      <LiveRegionProvider>{children}</LiveRegionProvider>
    </div>
  );
}
