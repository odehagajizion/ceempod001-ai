import { NextResponse } from 'next/server';
import { authConfig } from '@/lib/auth/config';
import { readMyJoiningFee, settleOpenPayments } from '@/lib/payments/data';
import { notConfigured } from '@/lib/supabase/proxy';
import { getViewer } from '@/lib/viewer';

/**
 * Where Paystack sends people back, and where "Check my payment" goes. Nothing in the address is read, so a made-up visit
 * achieves nothing: the person's own unfinished payments come from the database and each is checked with Paystack.
 */
export async function GET() {
  const config = authConfig();
  if (!config) return notConfigured();
  const viewer = await getViewer();
  let to = '/sign-in?next=%2Fregister%2Fpayment';
  if (viewer.signedIn) {
    const fee = await readMyJoiningFee();
    const result = fee ? await settleOpenPayments(fee) : 'unknown';
    to = result === 'paid' ? '/onboarding' : `/register/payment?result=${result}`;
  }
  return NextResponse.redirect(new URL(to, config.siteUrl), { status: 303, headers: { 'cache-control': 'no-store' } });
}
