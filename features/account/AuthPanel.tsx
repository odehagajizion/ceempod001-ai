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
import {
  FIELD_ORDER,
  readRegistration,
  validateRegistration,
  type AccountCategory,
  type RegistrationErrors,
} from '@/lib/registration';
import { DeclarationFields } from '../legal/DeclarationFields';
import { SessionExpiredNotice } from '../states/AppStates';
import {
  resendConfirmationAction,
  signInAction,
  signUpAction,
  type AuthFormState,
  type ResendState,
} from './actions';
import { CategoryChoice, ChosenCategory, GoogleButton, RegistrationFields, FeeNote } from './RegistrationParts';
import { Turnstile } from './Turnstile';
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
  if (reason === 'google-failed')
    return (
      <p className={styles.notice} role="status">
        <AppIcon name="info" size={18} />
        <span>
          Signing in with Google did not finish. Nothing has changed. Try again, or use your email address.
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

function AccountSwitch({ signUp }: { signUp: boolean }) {
  return (
    <nav aria-label="Account" className={styles.switch}>
      <Link href="/sign-in" className={styles.switchLink} aria-current={!signUp ? 'page' : undefined}>
        Sign in
      </Link>
      <Link href="/sign-up" className={styles.switchLink} aria-current={signUp ? 'page' : undefined}>
        Create account
      </Link>
    </nav>
  );
}

/** /sign-up: how someone wants to join, before any form (R1). */
export function SignUpChoice({ available }: { available: boolean }) {
  return (
    <section className={styles.panel} aria-labelledby="auth-title">
      <AccountSwitch signUp />
      <h1 id="auth-title" className={styles.title}>
        Welcome to Ceempod
      </h1>
      <p className={styles.lead}>
        <strong>How would you like to join?</strong> Choose the account that best describes how you intend to
        participate in the Ceempod ecosystem.
      </p>
      {!available && <NotConfiguredNotice />}
      <CategoryChoice base="/sign-up" />
      <p className={styles.alt}>
        Already have an account? <Link href="/sign-in">Sign in</Link>
      </p>
    </section>
  );
}

const RESEND_IDLE: ResendState = { status: 'idle' };

/** Ask for the confirmation email again. The answer never says whether the address has an account. */
function ResendConfirmation({ email, captchaSiteKey }: { email: string; captchaSiteKey: string | null }) {
  const [state, act, pending] = useActionState(resendConfirmationAction, RESEND_IDLE);
  return (
    <form action={act} className={styles.form} aria-busy={pending} data-resend>
      <input type="hidden" name="email" value={email} />
      <p>Nothing after a few minutes? Check your spam folder, or ask for another link.</p>
      <Turnstile siteKey={captchaSiteKey} resetOn={state} />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? 'Sending…' : 'Send the link again'}
      </Button>
      <p role={state.status === 'error' ? 'alert' : undefined} aria-live="polite" data-resend-result>
        {state.status === 'sent' &&
          'If this address is waiting to be confirmed, we have sent another link. Use the newest one.'}
        {state.status === 'error' && state.message}
      </p>
    </form>
  );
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
  category = 'individual',
  google = false,
  captchaSiteKey = null,
}: {
  mode: AuthMode;
  reason?: NoticeReason | null;
  next?: string;
  available: boolean;
  /** L2: the declarations in force for sign-up; null when the required policies are not published (closed). */
  declarations?: readonly DeclarationItem[] | null;
  /** R1: which way to join the sign-up form is for. */
  category?: AccountCategory;
  /** R1: the Google provider is switched on and sign-up is open. */
  google?: boolean;
  /** R1: the public Turnstile site key, or null when there is no CAPTCHA. */
  captchaSiteKey?: string | null;
}) {
  const signUp = mode === 'sign-up';
  const [state, formAction, pending] = useActionState(signUp ? signUpAction : signInAction, IDLE);
  const [show, setShow] = useState(false);
  const [clientErrors, setClientErrors] = useState<
    (CredentialErrors & DeclarationErrors & RegistrationErrors) | null
  >(null);
  const [ticked, setTicked] = useState<string[] | null>(null);
  const closed = signUp && !declarations;
  const errors = clientErrors ?? (state.status === 'error' ? (state.fields ?? {}) : {});
  const message = state.status === 'error' ? state.message : undefined;
  const messageRef = useFocusOnChange(message);
  const doneRef = useFocusOnChange(state.status === 'check-email');

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const e: CredentialErrors & DeclarationErrors & RegistrationErrors = {
      ...(signUp ? validateRegistration(readRegistration(data, category)) : {}),
      ...validateCredentials(
        mode,
        String(data.get('email') ?? ''),
        String(data.get('password') ?? ''),
      ),
    };
    delete e.orgEmail; // here the organisation's official address is the email address above
    // L2: every declaration box must be ticked (the server checks again, with the versions).
    const nowTicked = (declarations ?? []).map((d) => d.field).filter((f) => data.get(f) === 'yes');
    for (const d of declarations ?? [])
      if (!nowTicked.includes(d.field))
        e[d.field] = DECLARATIONS.find((x) => x.field === d.field)!.missing;
    if (hasErrors(e)) {
      event.preventDefault();
      setClientErrors(e);
      setTicked(nowTicked);
      const detail = FIELD_ORDER.find((f) => e[f]);
      const first = detail
        ? `reg-${detail}`
        : e.email
          ? 'auth-email'
          : e.password
            ? 'auth-password'
            : null;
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
      <AccountSwitch signUp={signUp} />

      <h1 id="auth-title" className={styles.title}>
        {!signUp
          ? 'Welcome back'
          : closed
            ? 'Join Ceempod'
            : category === 'organisation'
              ? 'Register your organisation'
              : 'Create your account'}
      </h1>
      <p className={styles.lead}>
        {signUp
          ? category === 'organisation'
            ? 'You create your own account as the contact person. Ceempod reviews the organisation before it can use the platform.'
            : 'One account, whether you are here to learn, to build, or both.'
          : 'Sign in to see your Pod, your projects and what needs you next.'}
      </p>

      {signUp && !closed && <ChosenCategory category={category} base="/sign-up" />}
      {signUp && !closed && <FeeNote category={category} />}
      {!signUp && <AuthNotice reason={reason} />}
      {!available && <NotConfiguredNotice />}

      {state.status === 'check-email' ? (
        <div className={styles.result} role="status" tabIndex={-1} ref={doneRef}>
          <h2 className={styles.resultTitle}>Check your email</h2>
          <p>
            If this address can be used for a new account, we have sent a link to confirm it. Open
            the link in this browser to finish creating your account.
          </p>
          {state.email && <ResendConfirmation email={state.email} captchaSiteKey={captchaSiteKey} />}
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
          {signUp && (
            <RegistrationFields
              category={category}
              values={state.status === 'error' ? state.values : undefined}
              errors={errors}
              askOfficialEmail={false}
            />
          )}
          <TextField
            id="auth-email"
            label={signUp && category === 'organisation' ? 'Official email address' : 'Email address'}
            hint={signUp && category === 'organisation' ? 'You sign in with this address.' : undefined}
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
          <Turnstile siteKey={captchaSiteKey} resetOn={state} />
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

      {google && !closed && state.status !== 'check-email' && (
        <GoogleButton category={signUp ? category : undefined} next={next} />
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
