import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/AppShell';

// Placeholder routes are not content: keep them out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Signed-in application area. NOT protected: authentication does not exist yet (Phase 3).
 * When auth is added, the session check belongs here (and in middleware/proxy), not in each page.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
