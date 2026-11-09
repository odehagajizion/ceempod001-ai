import type { Metadata } from 'next';
import { VentureApplicationFlow } from '@/features/ventures/VentureApplicationFlow';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.ventureApply.title };

/** Apply with a venture (UI-1D). Works in the browser; applications cannot be sent yet. */
export default function Page() {
  return <VentureApplicationFlow />;
}
