import type { ReactNode } from 'react';
import { FocusedLayout } from '@/components/layouts/FocusedLayout';

/** Public policy pages (L1): readable without signing in, in the same minimal frame as sign-in and sign-up. */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return <FocusedLayout>{children}</FocusedLayout>;
}
