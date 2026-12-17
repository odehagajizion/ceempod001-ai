import 'server-only';
import { paymentsLaunched } from '@/lib/legal/sign-up';
import { createAuthClient } from '@/lib/supabase/server';
import type { Viewer } from '@/lib/viewer';
import { feeIsDue, parseJoiningFee, signPayment, type JoiningFee } from './joining-fee';
import { paystackConfig, verify, type PaystackConfig, type Verified } from './paystack';

type AuthClient = NonNullable<Awaited<ReturnType<typeof createAuthClient>>>;

/** A payment problem, for the server log. Never an address, a reference, an amount or the provider's own words. */
export function logPaymentEvent(event: 'start-refused' | 'provider-unavailable' | 'confirm-refused' | 'duplicate-to-refund') {
  console.warn(JSON.stringify({ source: 'ceempod-payments', event, at: new Date().toISOString() }));
}

/** The signed-in person's own fee; null when it cannot be read. */
export async function readMyJoiningFee(): Promise<JoiningFee | null> {
  const supabase = await createAuthClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_my_joining_fee');
  return error ? null : parseJoiningFee(data);
}

/** Whether this person must pay before going on. Nobody who finished onboarding is ever asked. */
export async function joiningFeeDue(viewer: Viewer): Promise<boolean> {
  if (viewer.onboardingComplete !== false) return false;
  return feeIsDue(await readMyJoiningFee(), paymentsLaunched());
}

export type Settled = 'paid' | 'unpaid' | 'pending' | 'unknown';

/** Records what Paystack said about one payment, when it was paid. The database checks the signature and the facts. */
async function record(supabase: AuthClient, config: PaystackConfig, result: Verified): Promise<Settled> {
  if (result.state !== 'paid') return result.state;
  const p = result.payment;
  const { data, error } = await supabase.rpc('confirm_joining_payment', {
    p_reference: p.reference,
    p_amount_kobo: p.amountKobo,
    p_currency: p.currency,
    p_mode: p.mode,
    p_provider_id: p.providerId,
    p_paid_at: p.paidAt,
    p_signature: signPayment(p, config.signingKey),
  });
  if (error) {
    logPaymentEvent('confirm-refused');
    return 'unknown';
  }
  if (data === 'duplicate') logPaymentEvent('duplicate-to-refund');
  return 'paid';
}

/**
 * Settles every payment this person has started and not finished. This is how someone who paid and then closed the page
 * still gets in, and why nobody is sent to pay again while an earlier payment may have gone through.
 */
export async function settleOpenPayments(fee: JoiningFee): Promise<Settled> {
  if (fee.paid) return 'paid';
  if (!fee.open.length) return 'unpaid';
  const config = paystackConfig();
  const supabase = await createAuthClient();
  if (!config || !supabase || config.mode !== fee.mode) return 'unknown';
  const answers = await Promise.all(fee.open.map((reference) => verify(config, reference)));
  const results: Settled[] = [];
  // Recorded one at a time: if two succeeded, the second becomes a duplicate to refund.
  for (const answer of answers) results.push(await record(supabase, config, answer));
  for (const state of ['paid', 'unknown', 'pending'] as const) if (results.includes(state)) return state;
  return 'unpaid';
}
