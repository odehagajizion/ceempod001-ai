'use client';

import { startTransition, type FormEvent } from 'react';

/**
 * Submits a form to its action WITHOUT React's automatic form reset. React 19 resets a form after its action runs;
 * controlled checkboxes and radios then look chosen but are no longer sent, so a corrected form could never be
 * saved, and typed text was lost after an error. The form keeps `action={act}` for use without scripts.
 */
export function keepFields(act: (form: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter instanceof HTMLElement ? submitter : null);
    startTransition(() => act(data));
  };
}
