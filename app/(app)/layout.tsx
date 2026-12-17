import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/app-shell/AppShell';
import { openDeclarations } from '@/lib/legal/declarations';
import { signUpDeclarations } from '@/lib/legal/sign-up';
import { readMyPolicyStatus } from '@/lib/legal/declarations-data';
import { joiningFeeDue } from '@/lib/payments/data';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

// Placeholder routes are not content: keep them out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Signed-in application area (batch C1). proxy.ts redirects signed-out visitors first; this layout checks
 * the session again, and every loader re-checks it (getViewer) before returning data.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const viewer = await requireViewer();
  // R1: someone who has not chosen how they join and made the declarations does that first (while sign-up is open).
  if (viewer.registered === false && signUpDeclarations()) redirect('/register/complete');
  // P1: an individual pays the joining fee before using the app. Nobody who finished onboarding is asked.
  if (viewer.category === 'individual' && (await joiningFeeDue(viewer))) redirect('/register/payment');
  // L2: a member whose declarations are missing or out of date confirms them first (only once the policies are
  // published). If the status cannot be read, the database still refuses member actions without them.
  if (viewer.onboardingComplete && openDeclarations()) {
    const status = await readMyPolicyStatus();
    if (status && status.pending.length > 0) redirect('/legal/accept');
  }
  return (
    <AppShell viewer={viewer}>
      {viewer.closingAt && (
        <p className={styles.notice} role="status" data-closing-banner>
          Your account is closing and is hidden from other members.{' '}
          <Link href="/settings/close-account">Cancel closure</Link>
        </p>
      )}
      {children}
    </AppShell>
  );
}
