import type { Metadata } from 'next';
import { ResetLinkExpired, ResetPasswordPanel } from '@/features/account/PasswordPanels';
import { ROUTES } from '@/lib/routes';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.resetPassword.title };

/** Needs the session that the reset link creates (via /auth/callback). Without one, the link has expired. */
export default async function Page() {
  const viewer = await getViewer();
  return viewer.signedIn ? <ResetPasswordPanel /> : <ResetLinkExpired />;
}
