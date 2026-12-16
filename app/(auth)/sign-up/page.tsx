import type { Metadata } from 'next';
import { connection } from 'next/server';
import { AuthPanel, SignUpChoice } from '@/features/account/AuthPanel';
import { authConfig, googleSignInEnabled, turnstileSiteKey } from '@/lib/auth/config';
import { openDeclarations } from '@/lib/legal/declarations';
import { parseCategory } from '@/lib/registration';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.signUp.title };

/**
 * Rendered per request, so the "accounts are open" check reads this server's settings, not the build's. L2: the
 * declarations are those in force now; none (sign-up closed) while the required policies are not published.
 * R1: how to join comes first, then that category's form (`?as=`). It picks a form; it grants nothing.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ as?: string | string[] }> }) {
  await connection();
  const category = parseCategory((await searchParams).as);
  const declarations = openDeclarations();
  if (!category && declarations) return <SignUpChoice available={authConfig() !== null} />;
  return (
    <AuthPanel
      key={category}
      mode="sign-up"
      category={category ?? 'individual'}
      available={authConfig() !== null}
      declarations={declarations}
      google={googleSignInEnabled() && declarations !== null}
      captchaSiteKey={turnstileSiteKey()}
    />
  );
}
