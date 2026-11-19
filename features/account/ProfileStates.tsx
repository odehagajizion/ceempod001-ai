import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/Display';
import styles from './settings.module.css';

/** Profile and privacy before onboarding is finished (P-12): there is nothing to edit or share yet. */
export function FinishSetupFirst({ title }: { title: string }) {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      <EmptyState
        title="Finish setting up first"
        action={<ButtonLink href="/onboarding">Continue setup</ButtonLink>}
      >
        <p>Your profile is made from your setup answers. Finish setting up, then come back here.</p>
      </EmptyState>
    </div>
  );
}

/** The member's own profile could not be read: never an empty form that could overwrite it. */
export function ProfileUnavailable({ title }: { title: string }) {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      <ErrorState title="Your profile could not be loaded">
        <p>Nothing is lost. Try again shortly.</p>
      </ErrorState>
    </div>
  );
}
