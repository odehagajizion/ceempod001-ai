'use client';

import Link from 'next/link';
import { useRef, useState, type FormEvent } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { TextField } from '@/components/ui/Field';
import { SessionExpiredNotice } from '../states/AppStates';
import styles from './account.module.css';

export type AuthMode = 'sign-in' | 'sign-up';

const MIN_PASSWORD = 12;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Errors {
  email?: string;
  password?: string;
}

/**
 * One sign-in / sign-up experience for everyone (learners and builders alike). The two modes share this
 * panel and switch by URL, so each is linkable.
 *
 * Authentication does not exist yet (batch C1). The form validates input, then shows that accounts are not
 * open. It never sends, stores or logs what was typed, and it clears the password after every attempt.
 */
export function AuthPanel({ mode, expired = false }: { mode: AuthMode; expired?: boolean }) {
  const signUp = mode === 'sign-up';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [attempted, setAttempted] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  function validate(): Errors {
    const e: Errors = {};
    if (!EMAIL.test(email.trim())) e.email = 'Enter an email address like name@example.com.';
    if (password === '') e.password = 'Enter your password.';
    else if (signUp && password.length < MIN_PASSWORD)
      e.password = `Use at least ${MIN_PASSWORD} characters.`;
    return e;
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const e = validate();
    setErrors(e);
    const first = e.email ? 'auth-email' : e.password ? 'auth-password' : null;
    if (first) return document.getElementById(first)?.focus();
    // Valid input, but there is no account service to send it to. Nothing leaves the page.
    setPassword('');
    setShow(false);
    setAttempted(true);
    requestAnimationFrame(() => resultRef.current?.focus());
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

      {expired && <SessionExpiredNotice />}

      <p className={styles.notice} data-backend-notice>
        <AppIcon name="info" size={18} />
        <span>
          Accounts are not open yet. You can try this form, but nothing you enter is sent or saved.
        </span>
      </p>

      {attempted ? (
        <div className={styles.result} role="status" tabIndex={-1} ref={resultRef}>
          <h2 className={styles.resultTitle}>
            {signUp ? 'Account creation is not open yet' : 'Sign-in is not open yet'}
          </h2>
          <p>
            Ceempod accounts open with the authentication release. Your details were checked on this
            page only and were not sent anywhere.
          </p>
          <div className={styles.actions}>
            {signUp && <ButtonLink href="/onboarding">Preview profile setup</ButtonLink>}
            <Button variant="secondary" onClick={() => setAttempted(false)}>
              Back to the form
            </Button>
          </div>
        </div>
      ) : (
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          <TextField
            id="auth-email"
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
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
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
          <Button type="submit" block>
            {signUp ? 'Create account' : 'Sign in'}
          </Button>
        </form>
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
