import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FocusedLayout } from '@/components/layouts/FocusedLayout';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Onboarding runs outside the app shell (readiness plan §4), after sign-up. Saving answers is batch C2. */
export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  await requireViewer('/onboarding');
  return <FocusedLayout>{children}</FocusedLayout>;
}
