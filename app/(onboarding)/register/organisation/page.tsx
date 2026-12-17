import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ButtonLink } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/Display';
import styles from '@/features/account/account.module.css';
import { formatInZone } from '@/lib/onboarding';
import { readMyOrganisationRegistration, type OrganisationRegistration } from '@/lib/registration-data';
import { joiningFeeDue } from '@/lib/payments/data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.registerOrganisation.title };

const STATUS: Record<OrganisationRegistration['status'], { label: string; text: string }> = {
  pending: {
    label: 'Waiting for review',
    text: 'Ceempod has to approve an organisation before it can do anything on the platform. Until then it cannot publish projects, see or invite members, or add colleagues.',
  },
  approved: { label: 'Approved', text: 'Ceempod has approved this organisation.' },
  rejected: { label: 'Not approved', text: 'Ceempod did not approve this organisation.' },
  suspended: { label: 'Suspended', text: 'Ceempod has suspended this organisation.' },
};

/** Where the signed-in person's organisation registration stands (R1). Their own row only (RLS). Grants nothing. */
export default async function Page() {
  const viewer = await requireViewer('/register/organisation');
  const registration = await readMyOrganisationRegistration(viewer.userId ?? '');
  if (registration === null) redirect('/home');
  const feeDue = await joiningFeeDue(viewer);
  return (
    <section className={styles.panel} aria-labelledby="organisation-title" data-organisation-registration>
      <h1 id="organisation-title" className={styles.title}>
        Your organisation’s registration
      </h1>
      {!registration ? (
        <ErrorState title="This could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      ) : (
        <>
          <div className={styles.result}>
            <h2 className={styles.resultTitle}>{registration.name}</h2>
            <p>
              <strong>{STATUS[registration.status].label}</strong>. Sent on{' '}
              {formatInZone(registration.submittedAt, viewer.timeZone, 'date')}.
            </p>
            <p>{STATUS[registration.status].text}</p>
          </div>
          <p className={styles.lead}>
            {feeDue
              ? 'Registering an organisation is free. To take part yourself as a member, you pay the individual joining fee once.'
              : 'Your own account is ready. You can use Ceempod as a member in the meantime.'}
          </p>
        </>
      )}
      <div className={styles.actions}>
        {viewer.onboardingComplete ? (
          <ButtonLink href="/home">Go to Home</ButtonLink>
        ) : (
          <ButtonLink href="/onboarding">Set up your member profile</ButtonLink>
        )}
      </div>
    </section>
  );
}
