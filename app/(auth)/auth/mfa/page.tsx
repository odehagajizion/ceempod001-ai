import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { NoFactorPanel, StepUpPanel } from '@/features/account/SecurityPanels';
import { safeNext } from '@/lib/auth/policy';
import { ROUTES } from '@/lib/routes';
import { currentAal, requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.mfaStepUp.title };

/**
 * /auth/mfa (MFA spec v3 §3.2): step-up from aal1 to aal2. Signed out: sign in first. Already aal2: continue
 * to the safe `next`. No verified authenticator app: explain, with no way through.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  const viewer = await requireViewer('/auth/mfa');
  if ((await currentAal()) === 'aal2') redirect(next);
  return viewer.verifiedTotp ? <StepUpPanel next={next} /> : <NoFactorPanel />;
}
