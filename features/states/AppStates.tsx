'use client';

import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/Display';
import styles from './states.module.css';

/** Shown while a page in the app loads. The text label is announced; the bars are decorative. */
export function AppLoading() {
  return (
    <div className={styles.wrap} aria-busy="true">
      <Skeleton lines={2} label="Loading the page" />
      <div className={styles.grid} aria-hidden="true">
        <Skeleton lines={4} label="Loading" />
        <Skeleton lines={4} label="Loading" />
      </div>
    </div>
  );
}

/**
 * Shown when a page fails. Plain words, a retry and a way out; never the raw error, which can contain
 * internal details. `reset` re-renders the page that failed.
 */
export function AppErrorView({ reset, home = '/home' }: { reset: () => void; home?: string }) {
  return (
    <div className={styles.wrap}>
      <ErrorState
        title="Something went wrong"
        headingLevel={2}
        action={
          <div className={styles.actions}>
            <Button onClick={reset}>Try again</Button>
            <ButtonLink href={home} variant="secondary">
              Go to Home
            </ButtonLink>
          </div>
        }
      >
        <p>
          This page could not be shown. Nothing you saved is lost. Try again, or go back to Home.
        </p>
      </ErrorState>
    </div>
  );
}

/** Shown on sign-in when a session has ended. Driven only by a fixed reason code, never by free text. */
export function SessionExpiredNotice() {
  return (
    <p className={styles.expired} role="status">
      <AppIcon name="clock" size={18} />
      <span>
        Your session ended, so you were signed out. Sign in again to continue where you left off.
      </span>
    </p>
  );
}
