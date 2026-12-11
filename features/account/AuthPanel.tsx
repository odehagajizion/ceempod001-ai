'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import {
  MIN_PASSWORD,
  hasErrors,
  validateCredentials,
  type AuthMode,
  type CredentialErrors,
  type NoticeReason,
} from '@/lib/auth/policy';
import { DECLARATIONS, SIGN_UP_CLOSED } from '@/lib/legal/declaration-text';
import type { DeclarationErrors, DeclarationItem } from '@/lib/legal/declarations';
import { DeclarationFields } from '../legal/DeclarationFields';
import { SessionExpiredNotice } from '../states/AppStates';
import { signInAction, signUpAction, type AuthFormState } from './actions';
import styles from './account.module.css';

export type { AuthMode };

const IDLE: AuthFormState = { status: 'idle' };

/** Fixed notices for the sign-in page, chosen by a code (lib/auth/policy.ts), never by free text. */
export function AuthNotice({ reason }: { reason: NoticeReason | null }) {
  if (reason === 'expired') return <SessionExpiredNotice />;
  if (reason === 'signed-out')
    return (
      <p className={styles.notice} role="status">
        <AppIcon name="check" size={18} />
        <span>You have signed out.</span>
      </p>
    );
  if (reason === 'link-expired')
    return (
      <p className={styles.notice} role="status">
        <AppIcon name="clock" size={18} />
        <span>
          That link has expired or was already used.{' '}
          <Link href="/forgot-password">Request a new one</Link> or sign in.
        </span>
      </p>
    );
  return null;
}

/** Shown when the auth service is not configured on this server: nothing is sent. */
export function NotConfiguredNotice() {
  return (
    <p className={styles.notice} data-backend-notice>
      <AppIcon name="info" size={18} />
      <span>Accounts are not open yet. You can try this form, but nothing you enter is sent.</span>
    </p>
  );
}

/** Moves focus to the message after a server answer, so it is read out and seen. */
export function useFocusOnChange<T>(value: T) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (value) ref.current?.focus();
  }, [value]);
  return ref;
}

/**
 * One sign-in / sign-up experience for everyone (learners and builders alike). The two modes share this
 * panel and switch by URL, so each is linkable. Input is checked here first, then again on the server.
 * The password is never kept: the form clears it after every attempt.
 */
export function AuthPanel({
  mode,
  reason = null,
  next = '',
  available,
  declarations = null,
}: {
  mode: AuthMode;
  reason?: NoticeReason | null;
  next?: string;
  available: boolean;
  /** L2: the declarations in force for sign-up; null when the required policies are not published (closed). */
  declarations?: readonly DeclarationItem[] | null;
}) {
  const signUp = mode === 'sign-up';
  const [state, formAction, pending] = useActionState(signUp ? signUpAction : signInAction, IDLE);
  const [show, setShow] = useState(false);
  const [clientErrors, setClientErrors] = useState<(CredentialErrors & DeclarationErrors) | null>(
    null,
  );
  const [ticked, setTicked] = useState<string[] | null>(null);
  const closed = signUp && !declarations;
  const errors = clientErrors ?? (state.status === 'error' ? (state.fields ?? {}) : {});
  const message = state.status === 'error' ? state.message : undefined;
  const messageRef = useFocusOnChange(message);
  const doneRef = useFocusOnChange(state.status === 'check-email');

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const e: CredentialErrors & DeclarationErrors = validateCredentials(
      mode,
      String(data.get('email') ?? ''),
      String(data.get('password') ?? ''),
    );
    // L2: every declaration box must be ticked (the server checks again, with the versions).
    const nowTicked = (declarations ?? []).map((d) => d.field).filter((f) => data.get(f) === 'yes');
    for (const d of declarations ?? [])
      if (!nowTicked.includes(d.field))
        e[d.field] = DECLARATIONS.find((x) => x.field === d.field)!.missing;
    if (hasErrors(e)) {
      event.preventDefault();
      setClientErrors(e);
      setTicked(nowTicked);
      const first = e.email ? 'auth-email' : e.password ? 'auth-password' : null;
      // Otherwise the first unticked declaration (found directly: the error state has not rendered yet).
      const box = (declarations ?? []).find((d) => !nowTicked.includes(d.field));
      if (first) document.getElementById(first)?.focus();
      else if (box)
        (
          event.currentTarget.querySelector(`input[name="${box.field}"]`) as HTMLElement | null
        )?.focus();
      return;
    }
    setClientErrors(null);
    setTicked(nowTicked);
    setShow(false);
  }

  return (
    <section className={styles.panel} aria-labelledby="auth-title">
      <nav aria-label="Account" className={styles.switch}>
        <Link
          href="/sign-in"
          className={styles.switchLink}
          aria-current={!signUp ? 'page' : undefined}
        >
          Sign in
        </Link>
        <Link
          href="/sign-up"
          className={styles.switchLink}
          aria-current={signUp ? 'page' : undefined}
        >
          Create account
        </Link>
      </nav>

      <h1 id="auth-title" className={styles.title}>
        {signUp ? 'Join Ceempod' : 'Welcome back'}
      </h1>
      <p className={styles.lead}>
        {signUp
          ? 'One account for everyone, whether you are here to learn, to build, or both.'
          : 'Sign in to see your Pod, your projects and what needs you next.'}
      </p>

      {!signUp && <AuthNotice reason={reason} />}
      {!available && <NotConfiguredNotice />}

      {state.status === 'check-email' ? (
        <div className={styles.result} role="status" tabIndex={-1} ref={doneRef}>
          <h2 className={styles.resultTitle}>Check your email</h2>
          <p>
            If this address can be used for a new account, we have sent a link to confirm it. Open
            the link on this device to finish creating your account.
          </p>
        </div>
      ) : closed ? (
        <p className={styles.notice} role="status" data-signup-closed>
          <AppIcon name="info" size={18} />
          <span>{SIGN_UP_CLOSED}</span>
        </p>
      ) : (
        <form
          className={styles.form}
          action={formAction}
          onSubmit={onSubmit}
          noValidate
          aria-busy={pending}
        >
          {message && (
            <div className={styles.error} role="alert" tabIndex={-1} ref={messageRef}>
              <AppIcon name="alert" size={18} />
              <span>{message}</span>
            </div>
          )}
          <input type="hidden" name="next" value={next} />
          <TextField
            id="auth-email"
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            required
            defaultValue={state.status === 'error' ? state.email : undefined}
            error={errors.email}
          />
          <div className={styles.passwordRow}>
            <TextField
              id="auth-password"
              label="Password"
              type={show ? 'text' : 'password'}
              name="password"
              autoComplete={signUp ? 'new-password' : 'current-password'}
              required
              hint={signUp ? `At least ${MIN_PASSWORD} characters.` : undefined}
              error={errors.password}
            />
            <Button
              type="button"
              variant="secondary"
              aria-pressed={show}
              onClick={() => setShow((v) => !v)}
            >
              {show ? 'Hide password' : 'Show password'}
            </Button>
          </div>
          {!signUp && (
            <p className={styles.alt}>
              <Link href="/forgot-password" className={styles.standaloneLink}>
                Forgot your password?
              </Link>
            </p>
          )}
          {signUp && declarations && (
            <DeclarationFields
              items={declarations}
              errors={errors}
              ticked={ticked ?? (state.status === 'error' ? (state.ticked ?? []) : [])}
            />
          )}
          <Button type="submit" block disabled={pending}>
            {pending
              ? signUp
                ? 'Creating your account…'
                : 'Signing in…'
              : signUp
                ? 'Create account'
                : 'Sign in'}
          </Button>
        </form>
      )}

      {signUp && (
        <p className={styles.alt} data-signup-policies>
          Before you join, you can read the <Link href="/legal/terms">Terms of Service</Link>, the{' '}
          <Link href="/legal/privacy">Privacy Policy</Link> and the{' '}
          <Link href="/legal/age-eligibility">Age and Eligibility Policy</Link>.{' '}
          <Link href="/legal">All policies</Link>
        </p>
      )}

      <p className={styles.alt}>
        {signUp ? 'Already have an account? ' : 'New to Ceempod? '}
        <Link href={signUp ? '/sign-in' : '/sign-up'}>
          {signUp ? 'Sign in' : 'Create an account'}
        </Link>
      </p>
    </section>
  );
}
