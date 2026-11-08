import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FocusedLayout } from '@/components/layouts/FocusedLayout';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Public sign-up / sign-in area. Placeholder only: no authentication is implemented (batch C1). */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <FocusedLayout>{children}</FocusedLayout>;
}
