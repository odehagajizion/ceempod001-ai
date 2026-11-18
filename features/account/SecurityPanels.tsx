'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { TextField } from '@/components/ui/Field';
import {
  cancelEnrolmentAction,
  confirmEnrolmentAction,
  removeFactorAction,
  startEnrolmentAction,
  stepUpAction,
  type MfaFormState,
} from './mfa-actions';
import { useFocusOnChange } from './AuthPanel';
import auth from './account.module.css';
import styles from './settings.module.css';

/**
 * MFA screens (MFA spec v3 §3, §7). Placeholder copy and layout from existing components: no design board
 * exists yet (NEW-33). Everything that matters runs in server actions; these components only show state.
 */
const IDLE: MfaFormState = { status: 'idle' };

function Alert({ message }: { message?: string }) {
  const ref = useFocusOnChange(message);
  if (!message) return null;
  return (
    <div className={auth.error} role="alert" tabIndex={-1} ref={ref}>
      <AppIcon name="alert" size={18} />
      <span>{message}</span>
    </div>
  );
}

function CodeField({ id }: { id: string }) {
  return (
    <TextField
      id={id}
      label="6-digit code"
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]{6}"
      maxLength={6}
      required
      hint="The code shown in your authenticator app right now."
    />
  );
}

export interface FactorSummary {
  id: string;
  name: string;
  addedOn: string;
}

/** /settings/security: status, add an authenticator app, remove it. */
export function SecurityPanel({
  factors,
  aal,
  holdsGuildRole,
  notice,
}: {
  factors: readonly FactorSummary[];
  aal: 'aal1' | 'aal2';
  holdsGuildRole: boolean;
  notice: 'added' | 'removed' | null;
}) {
  const [enrolState, startEnrolment, starting] = useActionState(startEnrolmentAction, IDLE);
  const [confirmState, confirm, confirming] = useActionState(
    confirmEnrolmentAction,
    IDLE,
  );
  const [removeState, remove, removing] = useActionState(removeFactorAction, IDLE);
  const [toRemove, setToRemove] = useState<FactorSummary | null>(null);
  const noticeRef = useFocusOnChange(notice);
  // The setup screen comes from starting the enrolment; a failed confirmation keeps it and shows why.
  const enrolling = enrolState.status === 'enrolling' ? enrolState : null;
  const confirmError = confirmState.status === 'error' ? confirmState.message : undefined;

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Security</h1>
        <p className={styles.lead}>
          An authenticator app adds a second step when you sign in. It is required for Guild access and
          optional for everyone else.
        </p>
      </header>

      {notice && (
        <p className={styles.notice} role="status" tabIndex={-1} ref={noticeRef}>
          <AppIcon name="check" size={18} />
          <span>{notice === 'added' ? 'Authenticator app added.' : 'Authenticator app removed.'}</span>
        </p>
      )}

      <section className={styles.panel} aria-labelledby="security-app">
        <h2 id="security-app" className={styles.panelTitle}>
          Authenticator app
        </h2>
        {factors.length > 0 ? (
          <>
            <ul className={styles.stack}>
              {factors.map((f) => (
                <li key={f.id} className={styles.privacyRow}>
                  <span>
                    <span className={styles.rowTitle}>{f.name}</span>
                    <span className={styles.muted}> Added {f.addedOn}</span>
                  </span>
                  <Button type="button" variant="secondary" onClick={() => setToRemove(f)}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
            {aal !== 'aal2' && (
              <p className={styles.muted}>
                To remove it, you will first be asked for a code from the app.
              </p>
            )}
            <Alert message={removeState.status === 'error' ? removeState.message : undefined} />
            <form action={remove} id="remove-factor-form">
              <input type="hidden" name="factorId" value={toRemove?.id ?? ''} />
            </form>
            <ConfirmDialog
              open={toRemove !== null}
              onCancel={() => setToRemove(null)}
              onConfirm={() => {
                (document.getElementById('remove-factor-form') as HTMLFormElement | null)?.requestSubmit();
                setToRemove(null);
              }}
              title="Remove your authenticator app?"
              confirmLabel="Remove app"
              tone="danger"
              busy={removing}
            >
              {holdsGuildRole
                ? 'Your Guild access stops immediately. To get it back, add a new app and ask a Guild lead to confirm your role again.'
                : 'You will no longer be asked for a code when you sign in. You can add an app again at any time.'}
            </ConfirmDialog>
          </>
        ) : enrolling ? (
          <div className={styles.stack}>
            <p>Scan this code with your authenticator app, then enter the 6-digit code it shows.</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- the Auth service returns an SVG data URL */}
            <img
              src={enrolling.qr}
              alt="QR code for your authenticator app. If you cannot scan it, enter the setup key below instead."
              width={180}
              height={180}
            />
            <p>
              Setup key (if you cannot scan): <code aria-label="Setup key">{enrolling.secret}</code>
            </p>
            <Alert message={confirmError} />
            <form action={confirm} className={styles.form}>
              <input type="hidden" name="factorId" value={enrolling.factorId} />
              <CodeField id="enrol-code" />
              <div className={styles.saveRow}>
                <Button type="submit" disabled={confirming}>
                  {confirming ? 'Checking…' : 'Add app'}
                </Button>
              </div>
            </form>
            <form action={cancelEnrolmentAction}>
              <input type="hidden" name="factorId" value={enrolling.factorId} />
              <Button type="submit" variant="secondary">
                Cancel
              </Button>
            </form>
          </div>
        ) : (
          <div className={styles.stack}>
            <p className={styles.muted}>No authenticator app yet.</p>
            <Alert message={enrolState.status === 'error' ? enrolState.message : undefined} />
            <form action={startEnrolment}>
              <Button type="submit" disabled={starting}>
                {starting ? 'Preparing…' : 'Add an authenticator app'}
              </Button>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}

/** /auth/mfa: confirm it is you with the code from your authenticator app, then continue to `next`. */
export function StepUpPanel({ next }: { next: string }) {
  const [state, formAction, pending] = useActionState(stepUpAction, IDLE);
  return (
    <div className={auth.panel}>
      <h1 className={auth.title}>Confirm it’s you</h1>
      <p className={auth.lead}>Enter the code from your authenticator app to continue.</p>
      <Alert message={state.status === 'error' ? state.message : undefined} />
      <form action={formAction} className={auth.form}>
        <input type="hidden" name="next" value={next} />
        <CodeField id="step-up-code" />
        <div className={auth.actions}>
          <Button type="submit" block disabled={pending}>
            {pending ? 'Checking…' : 'Continue'}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** /auth/mfa without an authenticator app: there is no way through until one is added. */
export function NoFactorPanel() {
  return (
    <div className={auth.panel}>
      <h1 className={auth.title}>Your Guild access needs your authenticator app</h1>
      <p className={auth.lead}>
        Add an authenticator app in your security settings first. Then come back to continue.
      </p>
      <p>
        <Link href="/settings/security" className={auth.standaloneLink}>
          Go to security settings
        </Link>
      </p>
    </div>
  );
}
