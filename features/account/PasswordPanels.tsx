'use client';

import Link from 'next/link';
import { useActionState, useState, type FormEvent } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import {
  MIN_PASSWORD,
  hasErrors,
  validateEmail,
  validateNewPassword,
  type CredentialErrors,
} from '@/lib/auth/policy';
import { requestPasswordResetAction, updatePasswordAction, type AuthFormState } from './actions';
import { NotConfiguredNotice, useFocusOnChange } from './AuthPanel';
import { Turnstile } from './Turnstile';
import styles from './account.module.css';

const IDLE: AuthFormState = { status: 'idle' };

function ErrorMessage({ message }: { message?: string }) {
  const ref = useFocusOnChange(message);
  if (!message) return null;
  return (
    <div className={styles.error} role="alert" tabIndex={-1} ref={ref}>
      <AppIcon name="alert" size={18} />
      <span>{message}</span>
    </div>
  );
}

/** /forgot-password: always the same answer, so it cannot reveal which addresses have accounts. */
export function ForgotPasswordPanel({
  available,
  captchaSiteKey = null,
}: {
  available: boolean;
  captchaSiteKey?: string | null;
}) {
  const [state, formAction, pending] = useActionState(requestPasswordResetAction, IDLE);
  const [clientError, setClientError] = useState<string | null>(null);
  const sentRef = useFocusOnChange(state.status === 'sent');
  const error = clientError ?? (state.status === 'error' ? state.fields?.email : undefined);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const e = validateEmail(String(new FormData(event.currentTarget).get('email') ?? ''));
    setClientError(e ?? null);
    if (e) {
      event.preventDefault();
      document.getElementById('reset-email')?.focus();
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="forgot-title">
      <h1 id="forgot-title" className={styles.title}>
        Reset your password
      </h1>
      <p className={styles.lead}>Enter the email address for your account. We will send you a link to choose a new password.</p>
      {!available && <NotConfiguredNotice />}
      {state.status === 'sent' ? (
        <div className={styles.result} role="status" tabIndex={-1} ref={sentRef}>
          <h2 className={styles.resultTitle}>Check your email</h2>
          <p>
            If there is an account for that address, we have sent it a link to reset the password. The link
            works once, on this device.
          </p>
        </div>
      ) : (
        <form className={styles.form} action={formAction} onSubmit={onSubmit} noValidate aria-busy={pending}>
          <ErrorMessage message={state.status === 'error' ? state.message : undefined} />
          <TextField
            id="reset-email"
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            required
            defaultValue={state.status === 'error' ? state.email : undefined}
            error={error}
          />
          <Turnstile siteKey={captchaSiteKey} resetOn={state} />
          <Button type="submit" block disabled={pending}>
            {pending ? 'Sending…' : 'Send reset link'}
          </Button>
        </form>
      )}
      <p className={styles.alt}>
        Remembered it? <Link href="/sign-in">Sign in</Link>
      </p>
    </section>
  );
}

/** /reset-password: reached from the email link, which signs you in for this one purpose. */
export function ResetPasswordPanel() {
  const [state, formAction, pending] = useActionState(updatePasswordAction, IDLE);
  const [clientErrors, setClientErrors] = useState<CredentialErrors | null>(null);
  const [show, setShow] = useState(false);
  const doneRef = useFocusOnChange(state.status === 'updated');
  const errors = clientErrors ?? (state.status === 'error' ? (state.fields ?? {}) : {});

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const e = validateNewPassword(String(data.get('password') ?? ''), String(data.get('confirm') ?? ''));
    setClientErrors(hasErrors(e) ? e : null);
    if (hasErrors(e)) {
      event.preventDefault();
      document.getElementById(e.password ? 'new-password' : 'confirm-password')?.focus();
    } else setShow(false);
  }

  return (
    <section className={styles.panel} aria-labelledby="new-title">
      <h1 id="new-title" className={styles.title}>
        Choose a new password
      </h1>
      {state.status === 'updated' ? (
        <div className={styles.result} role="status" tabIndex={-1} ref={doneRef}>
          <h2 className={styles.resultTitle}>Password changed</h2>
          <p>Use your new password the next time you sign in.</p>
          <div className={styles.actions}>
            <ButtonLink href="/home">Go to Home</ButtonLink>
          </div>
        </div>
      ) : (
        <form className={styles.form} action={formAction} onSubmit={onSubmit} noValidate aria-busy={pending}>
          <ErrorMessage message={state.status === 'error' ? state.message : undefined} />
          <TextField
            id="new-password"
            label="New password"
            type={show ? 'text' : 'password'}
            name="password"
            autoComplete="new-password"
            required
            hint={`At least ${MIN_PASSWORD} characters.`}
            error={errors.password}
          />
          <TextField
            id="confirm-password"
            label="Type it again"
            type={show ? 'text' : 'password'}
            name="confirm"
            autoComplete="new-password"
            required
            error={errors.confirm}
          />
          <Button type="button" variant="secondary" aria-pressed={show} onClick={() => setShow((v) => !v)}>
            {show ? 'Hide passwords' : 'Show passwords'}
          </Button>
          <Button type="submit" block disabled={pending}>
            {pending ? 'Saving…' : 'Save new password'}
          </Button>
        </form>
      )}
    </section>
  );
}

/** /reset-password without a valid link. */
export function ResetLinkExpired() {
  return (
    <section className={styles.panel} aria-labelledby="expired-title">
      <h1 id="expired-title" className={styles.title}>
        This link has expired
      </h1>
      <p className={styles.lead}>Reset links work once and only for a short time. Request a new one.</p>
      <div className={styles.actions}>
        <ButtonLink href="/forgot-password">Request a new link</ButtonLink>
        <ButtonLink href="/sign-in" variant="secondary">
          Sign in
        </ButtonLink>
      </div>
    </section>
  );
}
