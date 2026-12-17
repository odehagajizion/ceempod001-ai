'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { SelectField, TextField, TextareaField } from '@/components/ui/Field';
import { JOINING_FEE, formatNaira } from '@/lib/payments/format';
import {
  LIMITS,
  ORGANISATION_CATEGORIES,
  type AccountCategory,
  type RegistrationDetails,
  type RegistrationErrors,
} from '@/lib/registration';
import { startGoogleAction, type GoogleState } from './registration-actions';
import styles from './account.module.css';

export const CATEGORY_TEXT = {
  individual: {
    name: 'Individual',
    subtitle: 'Learner & Builder',
    copy: 'For students, graduates, emerging professionals and skilled contributors who want to develop their capabilities, participate in practical projects, collaborate through Pods and build demonstrable experience.',
    cta: 'Continue as an Individual',
  },
  organisation: {
    name: 'Organisation',
    subtitle: 'Company, Startup, NGO & Institution',
    copy: 'For organisations interested in engaging emerging talent, supporting practical experiences, sponsoring projects and collaborating through the Ceempod ecosystem.',
    cta: 'Continue as an Organisation',
  },
} as const satisfies Record<AccountCategory, object>;

/** The two ways to join, as links, so each is addressable and works without scripts. */
export function CategoryChoice({ base }: { base: '/sign-up' | '/register/complete' }) {
  return (
    <div className={styles.choices} data-category-choice>
      {(['individual', 'organisation'] as const).map((c) => {
        const t = CATEGORY_TEXT[c];
        return (
          <section key={c} className={styles.choiceCard} aria-labelledby={`choice-${c}`}>
            <h2 id={`choice-${c}`} className={styles.resultTitle}>
              {t.name}
            </h2>
            <p className={styles.choiceSubtitle}>{t.subtitle}</p>
            <p className={styles.choiceCopy}>{t.copy}</p>
            <ButtonLink href={`${base}?as=${c}`}>
              {t.cta}
            </ButtonLink>
          </section>
        );
      })}
    </div>
  );
}

/** What joining costs (P1), before anyone types anything. */
export function FeeNote({ category }: { category: AccountCategory }) {
  return (
    <p className={styles.alt} data-fee-note>
      {category === 'organisation' ? (
        'Registering an organisation is free.'
      ) : (
        <>
          Joining costs <strong>{formatNaira(JOINING_FEE.amountKobo)}</strong>, paid once, after you confirm your email
          address.
        </>
      )}
    </p>
  );
}

/** Says which way to join this form is for, with the way back to the choice. */
export function ChosenCategory({ category, base }: { category: AccountCategory; base: string }) {
  const t = CATEGORY_TEXT[category];
  return (
    <p className={styles.alt} data-chosen-category={category}>
      Joining as: <strong>{t.name}</strong> ({t.subtitle}).{' '}
      <Link href={`${base}?as=choose`}>Change</Link>
    </p>
  );
}

/**
 * The details each category needs. `askOfficialEmail` is off at email sign-up, where the organisation's official
 * address is the sign-in address. Remounted when the server sends values back, so they survive the form's reset.
 */
export function RegistrationFields({
  category,
  values,
  errors,
  askOfficialEmail,
}: {
  category: AccountCategory;
  values?: Partial<RegistrationDetails>;
  errors: RegistrationErrors;
  askOfficialEmail: boolean;
}) {
  const organisation = category === 'organisation';
  return (
    <div key={JSON.stringify(values ?? {})} className={styles.form}>
      <input type="hidden" name="category" value={category} />
      {organisation && (
        <>
          <TextField id="reg-orgName" name="orgName" label="Organisation name" required autoComplete="organization"
            maxLength={LIMITS.name} defaultValue={values?.orgName} error={errors.orgName} />
          <SelectField id="reg-orgCategory" name="orgCategory" label="Kind of organisation" required
            defaultValue={values?.orgCategory ?? ''} error={errors.orgCategory}>
            <option value="">Choose one</option>
            {ORGANISATION_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </SelectField>
          {askOfficialEmail && (
            <TextField id="reg-orgEmail" name="orgEmail" label="Official email address" type="email" inputMode="email"
              required autoComplete="email" hint="The organisation’s own address, if it has one."
              defaultValue={values?.orgEmail} error={errors.orgEmail} />
          )}
        </>
      )}
      <TextField id="reg-fullName" name="fullName" label={organisation ? 'Your full name' : 'Full name'} required
        autoComplete="name" maxLength={LIMITS.fullName}
        hint={organisation ? 'You are the contact person.' : 'Private to you. You choose a display name later.'}
        defaultValue={values?.fullName} error={errors.fullName} />
      {organisation && (
        <>
          <TextField id="reg-orgPosition" name="orgPosition" label="Your position in the organisation" required
            autoComplete="organization-title" maxLength={LIMITS.position}
            defaultValue={values?.orgPosition} error={errors.orgPosition} />
          <TextField id="reg-orgWebsite" name="orgWebsite" label="Website" type="url" inputMode="url"
            autoComplete="url" maxLength={LIMITS.website} hint="For example https://example.org"
            defaultValue={values?.orgWebsite} error={errors.orgWebsite} />
          <TextareaField id="reg-orgDescription" name="orgDescription" label="About the organisation" required rows={4}
            maxLength={LIMITS.description} hint={`What it does, in a few sentences. At most ${LIMITS.description} characters.`}
            defaultValue={values?.orgDescription} error={errors.orgDescription} />
        </>
      )}
    </div>
  );
}

const IDLE: GoogleState = { status: 'idle' };

/** Its own form, after the email form. Shown only when Google is switched on and sign-up is open. */
export function GoogleButton({ category, next = '' }: { category?: AccountCategory; next?: string }) {
  const [state, act, pending] = useActionState(startGoogleAction, IDLE);
  return (
    <form action={act} className={styles.form} aria-busy={pending} data-google>
      <p className={styles.or}>or</p>
      {state.status === 'error' && (
        <div className={styles.error} role="alert">
          <AppIcon name="alert" size={18} />
          <span>{state.message}</span>
        </div>
      )}
      {category && <input type="hidden" name="category" value={category} />}
      <input type="hidden" name="next" value={next} />
      <Button type="submit" variant="secondary" block disabled={pending}>
        {pending ? 'Opening Google…' : 'Continue with Google'}
      </Button>
    </form>
  );
}
