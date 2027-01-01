'use client';

import { useActionState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/Display';
import { formatNaira } from '@/lib/payments/format';
import { useFocusOnChange } from './AuthPanel';
import { startPaymentAction, type PaymentState } from './payment-actions';
import styles from './account.module.css';

const IDLE: PaymentState = { status: 'idle' };
const RESULT = {
  unpaid: 'That payment was not completed. You can try again below.',
  pending: 'Your payment is still being processed. Wait a few minutes, then choose “Check my payment”. Please do not pay again.',
  unknown: 'We could not check your payment just now. Wait a few minutes, then choose “Check my payment”. Please do not pay again.',
} as const;

/** The joining fee, once, before setting up a member profile. Payment happens on Paystack's own page. */
export function JoiningFeePanel({
  amountKobo,
  testMode,
  canCheck,
  result,
}: {
  /** null: payments are not available on this server. */
  amountKobo: number | null;
  testMode: boolean;
  /** An earlier payment was started and not finished. */
  canCheck: boolean;
  result: keyof typeof RESULT | null;
}) {
  const [state, act, pending] = useActionState(startPaymentAction, IDLE);
  const message = state.status === 'error' ? state.message : null;
  const ref = useFocusOnChange(state.status === 'error' ? state : null);
  const amount = amountKobo === null ? '' : formatNaira(amountKobo);

  return (
    <section className={styles.panel} aria-labelledby="payment-title" data-joining-fee>
      <h1 id="payment-title" className={styles.title}>
        Pay your joining fee
      </h1>
      {amountKobo === null ? (
        <ErrorState title="Payments are not available just now">
          <p>Your account is safe and you have not been charged. Try again shortly.</p>
        </ErrorState>
      ) : (
        <>
          <p className={styles.lead}>
            Joining Ceempod as an individual costs <strong data-fee-amount>{amount}</strong>. You pay once. It is not a
            subscription.
          </p>
          {testMode && (
            <p className={styles.notice} data-test-mode>
              <AppIcon name="alert" size={18} />
              <span>Test mode: no real money is taken.</span>
            </p>
          )}
          {result && !message && (
            <p className={styles.notice} role="status" data-payment-result={result}>
              <AppIcon name="alert" size={18} />
              <span>{RESULT[result]}</span>
            </p>
          )}
          {message && (
            <div className={styles.error} role="alert" tabIndex={-1} ref={ref}>
              <AppIcon name="alert" size={18} />
              <span>{message}</span>
            </div>
          )}
          <form className={styles.form} action={act} aria-busy={pending}>
            <p className={styles.lead}>
              You pay on Paystack’s secure page. We send Paystack your email address and the amount. Ceempod never sees
              your card or bank details.
            </p>
            <Button type="submit" block disabled={pending}>
              {pending ? 'Opening Paystack…' : `Pay ${amount} with Paystack`}
            </Button>
          </form>
        </>
      )}
      {canCheck && (
        <form action="/register/payment/return" method="get" className={styles.actions}>
          <Button type="submit" variant="secondary">
            Check my payment
          </Button>
        </form>
      )}
    </section>
  );
}
