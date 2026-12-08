'use client';

import { useActionState, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusChip } from '@/components/ui/Display';
import { CONSENT_COPY, statusLabel, type MatchingConsent } from '@/lib/matching';
import { formatInZone } from '@/lib/onboarding';
import { setMatchingConsentAction, type ConsentState } from './matching-actions';
import styles from './settings.module.css';

const IDLE: ConsentState = { status: 'idle' };

/**
 * "Pod suggestions" in Privacy settings (E3a, PE-3): off by default. Turning it on is confirmed first; turning it off
 * applies at once. While suggestions are not live (R-19), the panel says so: nothing is suggested yet.
 * `consent` is null when the current choice could not be read; then nothing can be changed from here.
 */
export function MatchingConsentPanel({ consent, timeZone }: { consent: MatchingConsent | null; timeZone?: string }) {
  const [state, act, pending] = useActionState(setMatchingConsentAction, IDLE);
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const on = state.status === 'saved' ? state.on : consent?.on === true;

  return (
    <section className={styles.panel} aria-labelledby="privacy-suggestions" data-matching-consent>
      <h2 id="privacy-suggestions" className={styles.panelTitle}>
        {CONSENT_COPY.title}
      </h2>
      <p>{CONSENT_COPY.body}</p>
      {consent === null ? (
        <p className={styles.formError} role="alert">
          <AppIcon name="alert" size={16} />
          <span>Your choice could not be loaded. Nothing has changed; try again shortly.</span>
        </p>
      ) : (
        <>
          <p className={styles.rowTitle}>
            Pod suggestions:{' '}
            <StatusChip tone={on ? 'info' : 'neutral'} icon={on ? null : 'lock'}>
              {statusLabel(on)}
            </StatusChip>
          </p>
          {consent.changedAt && state.status !== 'saved' && (
            <p className={styles.muted}>Last changed {formatInZone(consent.changedAt, timeZone)}</p>
          )}
          {!consent.live && <p className={styles.muted}>{CONSENT_COPY.notLive}</p>}
          <div aria-live="polite">
            {state.status === 'saved' && (
              <p className={styles.notice} role="status" data-saved>
                <AppIcon name="check" size={18} />
                <span>Saved. Pod suggestions are {statusLabel(state.on).toLowerCase()}.</span>
              </p>
            )}
            {state.status === 'error' && (
              <p className={styles.formError} role="alert">
                <AppIcon name="alert" size={16} />
                <span>{state.message}</span>
              </p>
            )}
          </div>
          <form action={act} ref={form}>
            <input type="hidden" name="consent" value={on ? 'off' : 'on'} />
            {on ? (
              <Button type="submit" variant="secondary" disabled={pending}>
                Turn off Pod suggestions
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => setConfirming(true)} disabled={pending}>
                Turn on Pod suggestions
              </Button>
            )}
            <ConfirmDialog
              open={confirming}
              title="Turn on Pod suggestions?"
              confirmLabel="Turn on"
              busy={pending}
              onCancel={() => setConfirming(false)}
              onConfirm={() => {
                setConfirming(false);
                form.current?.requestSubmit();
              }}
            >
              <p>{CONSENT_COPY.confirm}</p>
            </ConfirmDialog>
          </form>
        </>
      )}
    </section>
  );
}
