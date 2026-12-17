/**
 * Paystack (P1): the only file that talks to the payment provider. Server only; nothing here runs in the browser.
 *
 *   PAYSTACK_SECRET_KEY   sk_test_… or sk_live_…. Its prefix decides the mode; the database refuses a payment made in
 *                         the other mode.
 *   PAYMENT_SIGNING_KEY   32 to 200 random characters, the same value as private.joining_fee_settings.signing_key.
 *   PAYSTACK_API_URL      tests only: a stand-in on THIS machine. Any other address is refused.
 *
 * Card details are typed on Paystack's own page and never reach Ceempod. Coming back from that page proves nothing:
 * every payment is checked with verify() first. Missing or malformed settings mean payments are unavailable.
 */
import type { ConfirmedPayment, PaymentMode } from './joining-fee.ts';

export interface PaystackConfig {
  secretKey: string;
  signingKey: string;
  mode: PaymentMode;
  apiUrl: string;
  /** Where Paystack's payment page lives. A redirect to anywhere else is refused. */
  checkoutOrigin: string;
}

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);
const TIMEOUT_MS = 10_000;

/** Arguments: tests only. */
export function paystackConfig(
  secretKey: string = process.env.PAYSTACK_SECRET_KEY ?? '',
  signingKey: string = process.env.PAYMENT_SIGNING_KEY ?? '',
  standIn: string = process.env.PAYSTACK_API_URL ?? '',
): PaystackConfig | null {
  const mode = /^sk_(test|live)_[A-Za-z0-9]{10,200}$/.exec(secretKey)?.[1] as PaymentMode | undefined;
  if (!mode || !/^[\x21-\x7e]{32,200}$/.test(signingKey)) return null;
  if (!standIn)
    return { secretKey, signingKey, mode, apiUrl: 'https://api.paystack.co', checkoutOrigin: 'https://checkout.paystack.com' };
  try {
    const u = new URL(standIn);
    if (!LOOPBACK.has(u.hostname) || mode !== 'test') return null;
    return { secretKey, signingKey, mode, apiUrl: u.origin, checkoutOrigin: u.origin };
  } catch {
    return null;
  }
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** One call. null: no usable answer (network, timeout, not JSON). Nothing from Paystack's answer is ever shown or logged. */
async function call(config: PaystackConfig, path: string, body?: object) {
  try {
    const res = await fetch(config.apiUrl + path, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${config.secretKey}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: res.status, body: obj(await res.json()) };
  } catch {
    return null;
  }
}

/** Opens a payment and returns the address of Paystack's payment page, or null. */
export async function initialize(
  config: PaystackConfig,
  p: { reference: string; amountKobo: number; email: string; callbackUrl: string },
): Promise<string | null> {
  const res = await call(config, '/transaction/initialize', {
    email: p.email,
    amount: p.amountKobo,
    currency: 'NGN',
    reference: p.reference,
    callback_url: p.callbackUrl,
  });
  const url = obj(res?.body.data).authorization_url;
  if (res?.status !== 200 || res.body.status !== true || typeof url !== 'string') return null;
  try {
    return new URL(url).origin === config.checkoutOrigin ? url : null;
  } catch {
    return null;
  }
}

/**
 * What Paystack says about a payment.
 *   paid       with the facts, as Paystack states them (the database compares them with what was asked for)
 *   unpaid     Paystack knows it is not paid, or has never seen it (the person never reached the payment page)
 *   pending    started, and may still succeed: nobody should pay again yet
 *   unknown    no usable answer: never treated as paid OR as unpaid
 */
export type Verified = { state: 'paid'; payment: ConfirmedPayment } | { state: 'unpaid' | 'pending' | 'unknown' };

export async function verify(config: PaystackConfig, reference: string): Promise<Verified> {
  const res = await call(config, `/transaction/verify/${encodeURIComponent(reference)}`);
  if (!res) return { state: 'unknown' };
  // Paystack answers 400 (404 in newer versions) with status false for a reference it has never seen.
  if ((res.status === 400 || res.status === 404) && res.body.status === false) return { state: 'unpaid' };
  if (res.status !== 200 || res.body.status !== true) return { state: 'unknown' };
  const d = obj(res.body.data);
  // The outer status only says the call worked; data.status is the payment's.
  if (d.reference !== reference) return { state: 'unknown' };
  if (['failed', 'abandoned', 'reversed'].includes(d.status as string)) return { state: 'unpaid' };
  if (['pending', 'ongoing', 'processing', 'queued'].includes(d.status as string)) return { state: 'pending' };
  const paidAt = typeof d.paid_at === 'string' ? Math.floor(Date.parse(d.paid_at) / 1000) : NaN;
  if (
    d.status !== 'success' ||
    typeof d.amount !== 'number' ||
    !Number.isSafeInteger(d.amount) ||
    d.currency !== 'NGN' ||
    (d.domain !== undefined && d.domain !== config.mode) ||
    typeof d.id !== 'number' ||
    !Number.isSafeInteger(d.id) ||
    !Number.isFinite(paidAt)
  )
    return { state: 'unknown' };
  return {
    state: 'paid',
    payment: { reference, amountKobo: d.amount, currency: 'NGN', mode: config.mode, providerId: String(d.id), paidAt },
  };
}
