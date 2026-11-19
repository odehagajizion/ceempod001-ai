import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { DecideRequest, LeaveOrClose } from '@/features/pods/PodLive';
import { formatInZone } from '@/lib/onboarding';
import { labelName, rhythmName, skillName, weeklyTimeName } from '@/lib/pod';
import { loadPod } from '@/lib/pod-data';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: 'Pod' };

/**
 * One Pod (E2a E-3, E-4, E-5): for its members only; anyone else, and any malformed id, gets 404. The Founder sees
 * pending requests and decides; members can leave; the Founder can close the Pod when alone. No removal (R-23).
 */
export default async function Page({ params }: { params: Promise<{ podId: string }> }) {
  const { podId } = await params;
  const viewer = await requireViewer(`/pods/${podId}`);
  const result = await loadPod(podId);
  if (result.kind === 'not-found') notFound();
  if (result.kind === 'unavailable')
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Pod</h1>
        <ErrorState title="This Pod could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      </div>
    );
  const p = result.data;
  const alone = p.members.length <= 1;
  return (
    <div className={styles.page} data-pod>
      <header className={styles.head}>
        <h1 className={styles.title}>{p.name}</h1>
        <p className={styles.lead}>{p.purpose}</p>
      </header>
      <section className={styles.panel} aria-labelledby="facts-title">
        <h2 id="facts-title" className={styles.panelTitle}>
          About this Pod
        </h2>
        <p className={styles.muted}>
          {p.focusSkills.map(skillName).join(', ')} · {weeklyTimeName(p.weeklyTime)} · {rhythmName(p.rhythm)}
        </p>
        <p className={styles.muted}>
          {p.openSeats > 0 ? `${p.openSeats} of ${p.seats} seats open` : `All ${p.seats} seats taken`}
        </p>
      </section>
      <section className={styles.panel} aria-labelledby="members-title">
        <h2 id="members-title" className={styles.panelTitle}>
          Members
        </h2>
        <ul className={styles.log} data-pod-members>
          {p.members.map((m, i) => (
            <li key={i} className={styles.logRow}>
              <p className={styles.rowTitle}>
                {m.name}
                {m.isMe && ' (you)'}{' '}
                <StatusChip tone="neutral">{m.role === 'founder' ? 'Founder' : labelName(m.label) || 'Member'}</StatusChip>
              </p>
            </li>
          ))}
        </ul>
        <p className={styles.muted}>Names show as each member allows in their privacy settings.</p>
      </section>
      {p.founderIsMe && (
        <section className={styles.panel} aria-labelledby="requests-title">
          <h2 id="requests-title" className={styles.panelTitle}>
            Requests to join
          </h2>
          {p.requests.length === 0 ? (
            <EmptyState icon="check" title="No requests waiting" headingLevel={3}>
              <p>New requests appear here. You decide who joins.</p>
            </EmptyState>
          ) : (
            <ul className={styles.log} data-pod-requests>
              {p.requests.map((r) => (
                <li key={r.requestId} className={styles.logRow}>
                  <p className={styles.rowTitle}>
                    {r.name} <StatusChip tone="info">{labelName(r.label)}</StatusChip>
                  </p>
                  {r.note && <p>{r.note}</p>}
                  <p className={styles.muted}>Sent {formatInZone(r.requestedAt, viewer.timeZone)}</p>
                  <DecideRequest podId={p.podId} requestId={r.requestId} name={r.name} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <section className={styles.panel} aria-labelledby="leave-title">
        <h2 id="leave-title" className={styles.panelTitle}>
          {p.founderIsMe ? 'Close the Pod' : 'Leave the Pod'}
        </h2>
        {p.founderIsMe ? (
          alone ? (
            <LeaveOrClose podId={p.podId} kind="close" />
          ) : (
            <p className={styles.muted}>
              As Founder, you cannot leave or remove anyone while the Pod has members. Handing over the Founder role comes
              later.
            </p>
          )
        ) : (
          <LeaveOrClose podId={p.podId} kind="leave" />
        )}
      </section>
    </div>
  );
}
