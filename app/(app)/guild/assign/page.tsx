import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EmptyState, ErrorState } from '@/components/ui/Display';
import { AppealQueue } from '@/features/review/AppealParts';
import { GuildToolsNav } from '@/features/guild/GuildToolsNav';
import { AssignScreen } from '@/features/review/AssignScreen';
import { loadAppealQueue, loadQueue, loadReviewerOptions } from '@/lib/review-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.guildAssign.title };

/** /guild/assign (D2): Guild lead only, at aal2 (MFA step-up first). The database checks both again. */
export default async function Page() {
  const viewer = await requireViewer('/guild/assign');
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild%2Fassign');
  const queue = await loadQueue();
  if (queue.kind === 'forbidden')
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Assign reviewers</h1>
        <EmptyState icon="lock" title="You need the Guild lead role to see this">
          <p>Only a Guild lead, with their authenticator app, can assign reviewers.</p>
        </EmptyState>
      </div>
    );
  if (queue.kind === 'unavailable')
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Assign reviewers</h1>
        <ErrorState title="The queue could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      </div>
    );
  const items = await Promise.all(
    queue.data.slice(0, 25).map(async (item) => {
      const options = await loadReviewerOptions(item.evidenceId);
      return { item, options: options.kind === 'ready' ? options.data : [] };
    }),
  );
  const appeals = await loadAppealQueue();
  return (
    <>
      <GuildToolsNav roles={viewer.roles} current="/guild/assign" />
      <AssignScreen items={items} timeZone={viewer.timeZone} />
      {appeals.kind === 'ready' && <AppealQueue items={appeals.data} timeZone={viewer.timeZone} />}
    </>
  );
}
