import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { GuildToolsNav } from '@/features/guild/GuildToolsNav';
import { FindAndGrant, RevokeRole } from '@/features/guild/PeopleParts';
import { parseHolders, roleName } from '@/lib/guild-people';
import { formatInZone } from '@/lib/onboarding';
import { ROUTES } from '@/lib/routes';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.guildPeople.title };

/**
 * /guild/people (Guild people spec v1; R-22 G-7): who holds roles, find a person by exact email, grant and revoke
 * with a reason. A Guild lead at aal2 only; the database checks every step again and records it.
 */
export default async function Page() {
  const viewer = await requireViewer('/guild/people');
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild%2Fpeople');
  const supabase = await createAuthClient();
  const res = supabase ? await supabase.rpc('get_role_holders' as never) : null;
  const forbidden = res?.error?.code === '42501';
  const holders = res && !res.error ? parseHolders(res.data) : null;
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Guild people</h1>
        <p className={styles.lead}>
          Who holds a role, and granting or revoking roles. Every change needs a reason and is
          recorded.
        </p>
        <GuildToolsNav roles={viewer.roles} current="/guild/people" />
      </header>
      {forbidden ? (
        <EmptyState icon="lock" title="You need the Guild lead role to see this">
          <p>Only a Guild lead, with their authenticator app, can grant or revoke roles.</p>
        </EmptyState>
      ) : !holders ? (
        <ErrorState title="Guild people could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      ) : (
        <>
          <section className={styles.panel} aria-labelledby="holders-title">
            <h2 id="holders-title" className={styles.panelTitle}>
              Who holds roles now
            </h2>
            {holders.length === 0 ? (
              <p className={styles.muted}>No one yet.</p>
            ) : (
              <ul className={styles.log} data-role-holders>
                {holders.map((h) => (
                  <li key={h.assignmentId} className={styles.logRow}>
                    <p className={styles.rowTitle}>
                      {h.name}
                      {h.isMe && ' (you)'}{' '}
                      <StatusChip tone="neutral">{roleName(h.role)}</StatusChip>
                      {h.role !== 'reviewer' && (
                        <>
                          {' '}
                          <StatusChip tone={h.factorBound ? 'success' : 'warning'}>
                            {h.factorBound ? 'Authenticator bound' : 'No authenticator bound'}
                          </StatusChip>
                        </>
                      )}
                    </p>
                    <p className={styles.muted}>
                      Since {formatInZone(h.grantedAt, viewer.timeZone)}
                    </p>
                    {!h.isMe && (
                      <RevokeRole
                        assignmentId={h.assignmentId}
                        label={`${roleName(h.role)} from ${h.name}`}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className={styles.panel} aria-labelledby="grant-title">
            <h2 id="grant-title" className={styles.panelTitle}>
              Grant a role
            </h2>
            <FindAndGrant />
          </section>
        </>
      )}
    </div>
  );
}
