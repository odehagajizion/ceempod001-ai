import type { Metadata } from 'next';
import { StartPodFlow } from '@/features/pods/StartPodFlow';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.podNew.title };

/** Start a Pod (UI-1B). Works in the browser; Pods cannot be saved until accounts and the database exist. */
export default function Page() {
  return <StartPodFlow />;
}
