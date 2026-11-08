import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FocusedLayout } from '@/components/layouts/FocusedLayout';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Onboarding runs outside the app shell (readiness plan §4). Placeholder only (batch C2). */
export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return <FocusedLayout>{children}</FocusedLayout>;
}
