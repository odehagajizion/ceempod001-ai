'use server';

import { redirect } from 'next/navigation';
import { authConfig } from '@/lib/auth/config';
import { authThrottle } from '@/lib/auth/throttle';
import { logPaymentEvent, readMyJoiningFee, settleOpenPayments } from '@/lib/payments/data';
import { parseStarted } from '@/lib/payments/joining-fee';
import { initialize, paystackConfig } from '@/lib/payments/paystack';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

export type PaymentState = { status: 'idle' } | { status: 'error'; message: string };

const MESSAGES = {
  unavailable: 'Payments are not available just now. You have not been charged. Try again shortly.',
  checking: 'We could not check an earlier payment, so we have not started another. Try again in a few minutes.',
  pending: 'Your earlier payment is still being processed. Wait a few minutes, then choose “Check my payment”.',
  started: 'A payment has already been started, perhaps in another tab. Finish it there, or wait a moment and try again.',
  limited: 'Too many attempts. Wait a while, then try again.',
} as const;
const fail = (message: string): PaymentState => ({ status: 'error', message });

/**
 * Starts the joining fee payment for the signed-in person and sends them to Paystack's page. Nothing about the payment is
 * taken from the form: the amount and reference come from the database, the email address from their session.
 */
export async function startPaymentAction(): Promise<PaymentState> {
  const viewer = await requireViewer('/register/payment');
  const key = `joining-fee:${viewer.userId ?? ''}`;
  if (authThrottle.blocked('onboardingPerAccount', key)) return fail(MESSAGES.limited);
  authThrottle.record('onboardingPerAccount', key);
  const config = paystackConfig();
  const site = authConfig()?.siteUrl;
  const supabase = await createAuthClient();
  const fee = await readMyJoiningFee();
  if (!config || !site || !supabase || !viewer.email || !fee?.required || fee.mode !== config.mode)
    return fail(MESSAGES.unavailable);

  const earlier = await settleOpenPayments(fee);
  if (earlier === 'paid') redirect('/onboarding');
  if (earlier === 'unknown') return fail(MESSAGES.checking);
  if (earlier === 'pending') return fail(MESSAGES.pending);

  const { data, error } = await supabase.rpc('start_joining_payment', { p_checked: fee.open });
  // 55006: another request started one since this one looked. Nobody is sent to pay twice.
  if (error?.code === '55006') return fail(MESSAGES.started);
  const started = error ? null : parseStarted(data);
  if (!started || started.mode !== config.mode) {
    logPaymentEvent('start-refused');
    return fail(error?.code === '54000' ? MESSAGES.limited : MESSAGES.unavailable);
  }
  const url = await initialize(config, {
    reference: started.reference,
    amountKobo: started.amountKobo,
    email: viewer.email,
    callbackUrl: `${site}/register/payment/return`,
  });
  if (!url) {
    logPaymentEvent('provider-unavailable');
    return fail(MESSAGES.unavailable);
  }
  redirect(url);
}
