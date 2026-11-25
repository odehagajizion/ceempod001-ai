import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/app-shell/AppShell';
import { openDeclarations } from '@/lib/legal/declarations';
import { readMyPolicyStatus } from '@/lib/legal/declarations-data';
import { requireViewer } from '@/lib/viewer';

// Placeholder routes are not content: keep them out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Signed-in application area (batch C1). proxy.ts redirects signed-out visitors first; this layout checks
 * the session again, and every loader re-checks it (getViewer) before returning data.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireViewer();
  // L2: a member whose declarations are missing or out of date confirms them first (only once the policies are
  // published). If the status cannot be read, the database still refuses member actions without them.
  if (viewer.onboardingComplete && openDeclarations()) {
    const status = await readMyPolicyStatus();
    if (status && status.pending.length > 0) redirect('/legal/accept');
  }
  return <AppShell viewer={viewer}>{children}</AppShell>;
}
