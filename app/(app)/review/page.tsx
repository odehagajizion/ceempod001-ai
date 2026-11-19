import type { Metadata } from 'next';
import Link from 'next/link';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { skillLabel } from '@/lib/learn';
import { formatInZone } from '@/lib/onboarding';
import { loadMyAppealCases, loadMyAssignments } from '@/lib/review-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.reviewQueue.title };

/** /review (D2): evidence assigned to the signed-in reviewer. The database decides who is a reviewer. */
export default async function Page() {
  const viewer = await requireViewer('/review');
  const [result, appeals] = await Promise.all([loadMyAssignments(), loadMyAppealCases()]);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Reviews</h1>
        <p className={styles.lead}>Evidence a Guild lead assigned to you. Open one to read it and send your review.</p>
      </header>
      {result.kind === 'forbidden' && (
        <EmptyState icon="lock" title="You need the reviewer role to see this">
          <p>Reviewers are assigned by the Guild. There is no way to request the role here.</p>
        </EmptyState>
      )}
      {result.kind === 'unavailable' && (
        <ErrorState title="Your reviews could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      )}
      {result.kind === 'ready' &&
        (result.data.length === 0 ? (
          <EmptyState icon="check" title="Nothing assigned to you">
            <p>New assignments appear here.</p>
          </EmptyState>
        ) : (
          <ol className={styles.log} data-review-list>
            {result.data.map((a) => (
              <li key={a.assignmentId} className={styles.logRow}>
                <p className={styles.rowTitle}>
                  <Link href={`/review/${a.assignmentId}`}>{a.title}</Link>{' '}
                  <StatusChip tone={a.status === 'sent' ? 'neutral' : 'info'}>
                    {a.status === 'sent' ? 'Sent' : a.waitingForReply ? 'Waiting for the member' : 'To review'}
                  </StatusChip>
                </p>
                <p className={styles.muted}>
                  {skillLabel(a.skill)} · assigned {formatInZone(a.assignedAt, viewer.timeZone)}
                </p>
              </li>
            ))}
          </ol>
        ))}
      {appeals.kind === 'ready' && appeals.data.length > 0 && (
        <section className={styles.panel} aria-labelledby="appeal-cases">
          <h2 id="appeal-cases" className={styles.panelTitle}>
            Appeals to decide
          </h2>
          <ol className={styles.log} data-appeal-list>
            {appeals.data.map((a) => (
              <li key={a.appealId} className={styles.logRow}>
                <p className={styles.rowTitle}>
                  <Link href={`/review/appeal/${a.appealId}`}>{a.title}</Link>{' '}
                  <StatusChip tone={a.status === 'decided' ? 'neutral' : 'info'}>{a.status === 'decided' ? 'Decided' : 'Appeal'}</StatusChip>
                </p>
                <p className={styles.muted}>
                  {skillLabel(a.skill)} · assigned {formatInZone(a.assignedAt, viewer.timeZone)}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
