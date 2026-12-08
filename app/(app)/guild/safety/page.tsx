import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { GuildToolsNav } from '@/features/guild/GuildToolsNav';
import { AssignReport } from '@/features/inbox/ReportParts';
import { formatInZone } from '@/lib/onboarding';
import { categoryName, statusName } from '@/lib/reports';
import { loadMySafetyCases, loadReportQueue, loadSafetyReviewers } from '@/lib/reports-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.guildSafety.title };

/**
 * /guild/safety (Fb; M-10): the Guild lead's report queue (category and age only) with assignment to an independent
 * safety reviewer; a safety reviewer's own assigned reports. Both at aal2; the database checks every step again.
 */
export default async function Page() {
  const viewer = await requireViewer('/guild/safety');
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild%2Fsafety');
  const [queue, cases] = await Promise.all([loadReportQueue(), loadMySafetyCases()]);
  const lead = queue.kind === 'ready';
  const reviewer = cases.kind === 'ready';
  const items = lead
    ? await Promise.all(
        queue.data.slice(0, 25).map(async (item) => {
          const r = await loadSafetyReviewers(item.reportId);
          return { item, reviewers: r.kind === 'ready' ? r.data : [] };
        }),
      )
    : [];
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Safety reports</h1>
        <p className={styles.lead}>
          Reports of single messages. The queue shows the concern and how long it has waited, never
          the message. Only the assigned safety reviewer reads the one reported message.
        </p>
        <GuildToolsNav roles={viewer.roles} current="/guild/safety" />
      </header>
      {!lead && !reviewer && (queue.kind === 'unavailable' || cases.kind === 'unavailable') ? (
        <ErrorState title="Reports could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      ) : !lead && !reviewer ? (
        <EmptyState icon="lock" title="You need a Guild safety role to see this">
          <p>
            Only a Guild lead or a Guild safety reviewer, with their authenticator app, can open
            reports.
          </p>
        </EmptyState>
      ) : null}
      {lead && (
        <section className={styles.panel} aria-labelledby="queue-title">
          <h2 id="queue-title" className={styles.panelTitle}>
            Open reports
          </h2>
          {items.length === 0 ? (
            <p className={styles.muted}>No open reports.</p>
          ) : (
            <ul className={styles.log} data-report-queue>
              {items.map(({ item, reviewers }) => (
                <li key={item.reportId} className={styles.logRow}>
                  <p className={styles.rowTitle}>
                    {item.ref} · {categoryName(item.category)}{' '}
                    <StatusChip tone="info">{statusName(item.status)}</StatusChip>
                  </p>
                  <p className={styles.muted}>
                    Received {formatInZone(item.createdAt, viewer.timeZone)}
                  </p>
                  <AssignReport
                    reportId={item.reportId}
                    refLabel={item.ref}
                    reviewers={reviewers}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {reviewer && (
        <section className={styles.panel} aria-labelledby="cases-title">
          <h2 id="cases-title" className={styles.panelTitle}>
            Assigned to you
          </h2>
          {cases.data.length === 0 ? (
            <p className={styles.muted}>Nothing assigned to you.</p>
          ) : (
            <ul className={styles.log} data-safety-cases>
              {cases.data.map((c) => (
                <li key={c.reportId} className={styles.logRow}>
                  <p className={styles.rowTitle}>
                    <Link href={`/guild/safety/${c.reportId}`}>
                      {c.ref} · {categoryName(c.category)}
                    </Link>{' '}
                    <StatusChip tone={c.status === 'closed' ? 'neutral' : 'info'}>
                      {c.status === 'closed' ? 'Closed' : 'To review'}
                    </StatusChip>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
