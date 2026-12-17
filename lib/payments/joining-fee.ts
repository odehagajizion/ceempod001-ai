/**
 * The one-off joining fee (P1). Pure: no network, no environment. The database (20261217120000) is the authority on the
 * amount, whether it is asked for and whether it is paid; this module reads its JSON defensively and signs what
 * Paystack confirmed.
 */
import { createHmac } from 'node:crypto';

export type PaymentMode = 'test' | 'live';

export interface JoiningFee {
  required: boolean;
  paid: boolean;
  amountKobo: number;
  mode: PaymentMode;
  /** Payments started and not finished: asked about again before anyone pays twice. */
  open: string[];
}

export const REFERENCE = /^ceempod-[0-9a-f]{32}$/;
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const isMode = (v: unknown): v is PaymentMode => v === 'test' || v === 'live';
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;

/** get_my_joining_fee() JSON; null when it cannot be read. */
export function parseJoiningFee(raw: unknown): JoiningFee | null {
  const o = obj(raw);
  if (typeof o.required !== 'boolean' || typeof o.paid !== 'boolean') return null;
  if (!isAmount(o.amount_kobo) || o.currency !== 'NGN' || !isMode(o.mode)) return null;
  const open = Array.isArray(o.open) ? o.open : [];
  return {
    required: o.required,
    paid: o.paid,
    amountKobo: o.amount_kobo,
    mode: o.mode,
    open: open.filter((r): r is string => typeof r === 'string' && REFERENCE.test(r)),
  };
}

/** start_joining_payment() JSON; null when malformed. */
export function parseStarted(raw: unknown): { reference: string; amountKobo: number; mode: PaymentMode } | null {
  const o = obj(raw);
  if (typeof o.reference !== 'string' || !REFERENCE.test(o.reference)) return null;
  if (!isAmount(o.amount_kobo) || o.currency !== 'NGN' || !isMode(o.mode)) return null;
  return { reference: o.reference, amountKobo: o.amount_kobo, mode: o.mode };
}

/**
 * Whether someone has to pay before going on. `fee` is null when the database could not say. Once sign-up needs payments
 * (`paymentsReady`), a fee that is switched off or unreadable holds people at the payment page instead of letting them in
 * free. Before that, the database alone decides, so nothing changes for anyone while the fee is off.
 */
export const feeIsDue = (fee: JoiningFee | null, paymentsReady: boolean): boolean =>
  fee ? !fee.paid && (fee.required || paymentsReady) : paymentsReady;

export interface ConfirmedPayment {
  reference: string;
  amountKobo: number;
  currency: string;
  mode: PaymentMode;
  providerId: string;
  /** Seconds since 1970. */
  paidAt: number;
}

/** The signature confirm_joining_payment() checks: the same facts, in the same order, with the same key. */
export const signPayment = (p: ConfirmedPayment, key: string): string =>
  createHmac('sha256', key)
    .update(['v1', p.reference, p.amountKobo, p.currency, p.mode, p.providerId, p.paidAt].join('|'))
    .digest('hex');
