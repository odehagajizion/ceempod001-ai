import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { FocusedLayout } from '@/components/layouts/FocusedLayout';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Public sign-up, sign-in and password reset area (batch C1). Signed-in visitors are sent on by proxy.ts. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <FocusedLayout>{children}</FocusedLayout>;
}
