import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/AppShell';
import { getViewer } from '@/lib/viewer';

// Placeholder routes are not content: keep them out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Signed-in application area. NOT protected yet: authentication arrives in batch C1, and its session
 * check belongs in the data access layer (every query and action), with proxy.ts for redirects only.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await getViewer();
  return <AppShell viewer={viewer}>{children}</AppShell>;
}
