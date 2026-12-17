import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { JoiningFeePanel } from '@/features/account/JoiningFeePanel';
import { signUpDeclarations } from '@/lib/legal/sign-up';
import { joiningFeeDue, readMyJoiningFee } from '@/lib/payments/data';
import { paystackConfig } from '@/lib/payments/paystack';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.registerPayment.title };

/** The joining fee (P1), after the email address is confirmed and registration is complete. `result` only picks a notice. */
export default async function Page({ searchParams }: { searchParams: Promise<{ result?: string | string[] }> }) {
  const viewer = await requireViewer('/register/payment');
  if (viewer.registered === false && signUpDeclarations()) redirect('/register/complete');
  if (!(await joiningFeeDue(viewer))) redirect('/onboarding');
  const fee = await readMyJoiningFee();
  const config = paystackConfig();
  const { result } = await searchParams;
  return (
    <JoiningFeePanel
      amountKobo={fee?.required && config?.mode === fee.mode ? fee.amountKobo : null}
      testMode={fee?.mode === 'test'}
      canCheck={!!fee?.open.length}
      result={result === 'unpaid' || result === 'pending' || result === 'unknown' ? result : null}
    />
  );
}
