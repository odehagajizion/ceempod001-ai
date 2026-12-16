import type { Metadata } from 'next';
import { connection } from 'next/server';
import { ForgotPasswordPanel } from '@/features/account/PasswordPanels';
import { authConfig, turnstileSiteKey } from '@/lib/auth/config';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.forgotPassword.title };

/** Rendered per request, so the "accounts are open" check reads this server's settings, not the build's. */
export default async function Page() {
  await connection();
  return <ForgotPasswordPanel available={authConfig() !== null} captchaSiteKey={turnstileSiteKey()} />;
}
