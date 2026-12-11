import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EmptyState, ErrorState } from '@/components/ui/Display';
import { GuildToolsNav } from '@/features/guild/GuildToolsNav';
import { ProposeLead } from '@/features/pods/LeadParts';
import { loadFounderless } from '@/lib/lead-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.guildPods.title };

/**
 * /guild/pods (R-26b IL-1, IL-4, IL-5): Pods whose Founder left Ceempod and that have no interim lead. A Guild lead at
 * aal2 proposes a current member; nothing changes unless that member accepts. The database checks every step again.
 */
export default async function Page() {
  const viewer = await requireViewer('/guild/pods');
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild%2Fpods');
  const result = await loadFounderless();
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Pods without a Founder</h1>
        <p className={styles.lead}>
          Pods whose Founder left Ceempod. Ask a member to look after one for now; they decide, and they never become its
          Founder.
        </p>
        <GuildToolsNav roles={viewer.roles} current="/guild/pods" />
      </header>
      {result.kind === 'forbidden' ? (
        <EmptyState icon="lock" title="You need the Guild lead role to see this">
          <p>Only a Guild lead, with their authenticator app, can propose interim leads.</p>
        </EmptyState>
      ) : result.kind === 'unavailable' ? (
        <ErrorState title="These Pods could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      ) : result.data.length === 0 ? (
        <EmptyState icon="check" title="Every Pod has a Founder or interim lead">
          <p>Pods appear here when their Founder leaves Ceempod.</p>
        </EmptyState>
      ) : (
        <ul className={styles.log} data-founderless-pods>
          {result.data.map((p) => (
            <ProposeLead key={p.podId} pod={p} timeZone={viewer.timeZone} />
          ))}
        </ul>
      )}
    </div>
  );
}
