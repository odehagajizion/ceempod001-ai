import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { CarryOutClosure } from '@/features/account/ClosureParts';
import { GuildToolsNav } from '@/features/guild/GuildToolsNav';
import { daysUntil, openItemLines, parseQueue } from '@/lib/closure';
import { formatInZone } from '@/lib/onboarding';
import { ROUTES } from '@/lib/routes';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.guildClosures.title };

/**
 * /guild/closures (L3a; L3-5 to L3-7, L3-11): account closures, oldest first, with the 30-day target. A Guild lead (aal2)
 * carries one out after its 14 days. The database checks every step again and records it.
 */
export default async function Page() {
  const viewer = await requireViewer('/guild/closures');
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild%2Fclosures');
  const supabase = await createAuthClient();
  const res = supabase ? await supabase.rpc('get_closure_queue') : null;
  const forbidden = res?.error?.code === '42501';
  const queue = res && !res.error ? parseQueue(res.data) : null;
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Account closures</h1>
        <p className={styles.lead}>
          Members who asked to close their account. Each can cancel for 14 days; after that, carry it out within 30 days of the
          request.
        </p>
        <GuildToolsNav roles={viewer.roles} current="/guild/closures" />
      </header>
      {forbidden ? (
        <EmptyState icon="lock" title="You need the Guild lead role to see this">
          <p>Only a Guild lead, with their authenticator app, can carry out closures.</p>
        </EmptyState>
      ) : !queue ? (
        <ErrorState title="Closures could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      ) : queue.length === 0 ? (
        <EmptyState icon="check" title="No accounts are closing">
          <p>Requests appear here when a member asks to close their account.</p>
        </EmptyState>
      ) : (
        <ul className={styles.log} data-closure-queue>
          {queue.map((q) => {
            const due = daysUntil(q.dueBy);
            return (
              <li key={q.requestId} className={styles.logRow} data-closure={q.requestId}>
                <p className={styles.rowTitle}>
                  {q.name}{' '}
                  <StatusChip tone={q.ready ? (due <= 9 ? 'danger' : 'info') : 'neutral'} icon={null}>
                    {q.ready ? (due < 0 ? 'Overdue' : `Ready · ${due} days to the 30-day target`) : `Cooling off until ${formatInZone(q.closeAfter, viewer.timeZone, 'date')}`}
                  </StatusChip>
                </p>
                <p className={styles.muted}>Asked {formatInZone(q.requestedAt, viewer.timeZone)}</p>
                {q.removalNote && (
                  <p>
                    <strong>Asked to remove:</strong> {q.removalNote}
                  </p>
                )}
                {openItemLines(q.openItems).length > 0 && (
                  <ul className={styles.bullets}>
                    {openItemLines(q.openItems).map((t) => <li key={t}>{t.replace(/^You /, 'They ')}</li>)}
                  </ul>
                )}
                {q.ready && <CarryOutClosure requestId={q.requestId} name={q.name} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
