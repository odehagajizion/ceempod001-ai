import type { Metadata } from 'next';
import { AuthPanel } from '@/features/account/AuthPanel';
import { authConfig, googleSignInEnabled, turnstileSiteKey } from '@/lib/auth/config';
import { noticeReason, safeNext } from '@/lib/auth/policy';
import { openDeclarations } from '@/lib/legal/declarations';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.signIn.title };

/** `?reason=` picks one of a few fixed notices and `?next=` a safe same-site path; nothing is echoed. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string | string[]; next?: string | string[] }>;
}) {
  const { reason, next } = await searchParams;
  return (
    <AuthPanel
      mode="sign-in"
      reason={noticeReason(reason)}
      next={typeof next === 'string' ? safeNext(next) : ''}
      available={authConfig() !== null}
      google={googleSignInEnabled() && openDeclarations() !== null}
      captchaSiteKey={turnstileSiteKey()}
    />
  );
}
