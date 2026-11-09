import type { Metadata } from 'next';
import { ResetLinkExpired, ResetPasswordPanel } from '@/features/account/PasswordPanels';
import { ROUTES } from '@/lib/routes';
import { hasFreshRecovery } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.resetPassword.title };

/**
 * Needs the session that a reset link has just created (via /auth/callback). Being signed in is not
 * enough: an ordinary session, or a reset session older than a few minutes, gets "request a new link".
 */
export default async function Page() {
  return (await hasFreshRecovery()) ? <ResetPasswordPanel /> : <ResetLinkExpired />;
}
