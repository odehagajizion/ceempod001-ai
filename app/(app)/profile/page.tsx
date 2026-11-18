import type { Metadata } from 'next';
import { ProfileEditor } from '@/features/account/ProfileEditor';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.profile.title };

/** UI-1E. Works in this browser tab; nothing is sent until accounts open. */
export default function Page() {
  return <ProfileEditor />;
}
