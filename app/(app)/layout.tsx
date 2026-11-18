import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/AppShell';
import { requireViewer } from '@/lib/viewer';

// Placeholder routes are not content: keep them out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Signed-in application area (batch C1). proxy.ts redirects signed-out visitors first; this layout checks
 * the session again, and every loader re-checks it (getViewer) before returning data.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireViewer();
  return <AppShell viewer={viewer}>{children}</AppShell>;
}
