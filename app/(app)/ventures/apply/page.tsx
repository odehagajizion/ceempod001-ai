import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/Button';
import { StatusChip, type Tone } from '@/components/ui/Display';
import { FinishSetupFirst } from '@/features/account/ProfileStates';
import { VentureApplicationFlow } from '@/features/ventures/VentureApplicationFlow';
import styles from '@/features/ventures/ventures.module.css';
import { ROUTES } from '@/lib/routes';
import { APPLICATION_STATUSES, latestFeedback } from '@/lib/ventures';
import { getMyApplications } from '@/lib/ventures-data';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.ventureApply.title };

/**
 * Apply with a venture (E1). One open application at a time (V-3): while one is with the Guild, this page points to
 * it; when the Guild asked for changes, it opens that application to update and resubmit (V-6). Otherwise a new
 * application. If the member's applications cannot be read, a new form is still safe: nothing can be overwritten,
 * and the database refuses a second open application. Applying needs finished onboarding (submit_venture refuses otherwise).
 */
export default async function Page() {
  const viewer = await requireViewer('/ventures/apply');
  if (viewer.onboardingComplete === false)
    return <FinishSetupFirst title={ROUTES.ventureApply.title} />;
  const mine = await getMyApplications(viewer);
  const open =
    mine.kind === 'ready'
      ? mine.data.find((a) => ['submitted', 'in-review', 'changes-requested'].includes(a.status))
      : undefined;

  if (open && open.status === 'changes-requested' && open.draft)
    return (
      <VentureApplicationFlow
        initial={open.draft}
        applicationId={open.id}
        feedback={latestFeedback(open)?.feedback}
      />
    );

  if (open) {
    const s = APPLICATION_STATUSES[open.status];
    return (
      <div className={styles.page}>
        <header className={styles.head}>
          <h1 className={styles.title}>You already have an application with the Guild</h1>
          <p className={styles.lead}>
            You can have one open application at a time. You can apply again once the Guild has
            decided.
          </p>
        </header>
        <section className={styles.card} aria-labelledby="open-title">
          <div className={styles.cardHead}>
            <h2 id="open-title" className={styles.cardTitle}>
              {open.name}
            </h2>
            <StatusChip tone={s.tone as Tone} icon={null}>
              {s.label}
            </StatusChip>
          </div>
          <p className={styles.muted}>{s.body}</p>
        </section>
        <div className={styles.actions}>
          <ButtonLink href="/ventures/applications">My applications</ButtonLink>
        </div>
      </div>
    );
  }

  return <VentureApplicationFlow />;
}
