import type { Metadata } from 'next';
import { AuthPanel } from '@/features/account/AuthPanel';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.signIn.title };

/** `?reason=expired` shows the session-ended notice. Only that fixed code is recognised; nothing is echoed. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string | string[] }>;
}) {
  const { reason } = await searchParams;
  return <AuthPanel mode="sign-in" expired={reason === 'expired'} />;
}
