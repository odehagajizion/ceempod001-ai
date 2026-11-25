import type { Metadata } from 'next';
import { connection } from 'next/server';
import { AuthPanel } from '@/features/account/AuthPanel';
import { authConfig } from '@/lib/auth/config';
import { openDeclarations } from '@/lib/legal/declarations';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.signUp.title };

/**
 * Rendered per request, so the "accounts are open" check reads this server's settings, not the build's. L2: the
 * declarations are those in force now; none (sign-up closed) while the required policies are not published.
 */
export default async function Page() {
  await connection();
  return (
    <AuthPanel mode="sign-up" available={authConfig() !== null} declarations={openDeclarations()} />
  );
}
