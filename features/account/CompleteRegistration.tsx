'use client';

import { useActionState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import type { DeclarationItem } from '@/lib/legal/declarations';
import type { AccountCategory, RegistrationDetails } from '@/lib/registration';
import { DeclarationFields } from '../legal/DeclarationFields';
import { useFocusOnChange } from './AuthPanel';
import { CategoryChoice, ChosenCategory, FeeNote, RegistrationFields } from './RegistrationParts';
import { completeRegistrationAction, type CompleteState } from './registration-actions';
import styles from './account.module.css';

const IDLE: CompleteState = { status: 'idle' };

/**
 * /register/complete: the last step for anyone signed in, with a confirmed address, whose registration is not
 * complete: every new Google account, and people who confirmed their email in another browser.
 */
export function CompleteRegistration({
  category,
  initial,
  declarations,
}: {
  /** null: ask first. */
  category: AccountCategory | null;
  initial: Partial<RegistrationDetails>;
  declarations: readonly DeclarationItem[];
}) {
  const [state, act, pending] = useActionState(completeRegistrationAction, IDLE);
  const error = state.status === 'error' ? state : null;
  const errors = error?.fields ?? {};
  // One summary for any refusal, so it is read out; each field also carries its own message.
  const message = error ? (error.message ?? 'Some answers need another look. Check the messages below.') : undefined;
  const ref = useFocusOnChange(error);

  return (
    <section className={styles.panel} aria-labelledby="complete-title" data-complete-registration>
      <h1 id="complete-title" className={styles.title}>
        {category ? 'One last step' : 'Welcome to Ceempod'}
      </h1>
      {!category ? (
        <>
          <p className={styles.lead}>
            <strong>How would you like to join?</strong> Choose the account that best describes how you intend to
            participate in the Ceempod ecosystem.
          </p>
          <CategoryChoice base="/register/complete" />
        </>
      ) : (
        <>
          <p className={styles.lead}>
            Your email address is confirmed. Check these details to finish creating your account.
          </p>
          <ChosenCategory category={category} base="/register/complete" />
          <FeeNote category={category} />
          <form className={styles.form} action={act} noValidate aria-busy={pending}>
            {message && (
              <div className={styles.error} role="alert" tabIndex={-1} ref={ref}>
                <AppIcon name="alert" size={18} />
                <span>{message}</span>
              </div>
            )}
            <RegistrationFields category={category} values={error?.values ?? initial} errors={errors} askOfficialEmail />
            <DeclarationFields
              key={(error?.ticked ?? []).join()}
              items={declarations}
              errors={errors}
              ticked={error?.ticked ?? []}
              legend="Before you finish"
            />
            <Button type="submit" block disabled={pending}>
              {pending ? 'Saving…' : 'Finish creating your account'}
            </Button>
          </form>
        </>
      )}
    </section>
  );
}
