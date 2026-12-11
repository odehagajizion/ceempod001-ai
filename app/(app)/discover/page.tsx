import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { AskToJoin, PodFilters } from '@/features/pods/PodLive';
import { leadTitle } from '@/lib/leads';
import { FOCUS_SKILLS, WEEKLY_TIME, interestName, rhythmName, skillName, weeklyTimeName } from '@/lib/pod';
import { loadMyPods, loadOpenPods } from '@/lib/pod-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.discover.title };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');

/**
 * Discover (E2a E-7): open Pods as cards, filtered by focus skill, weekly time and open seats. No suggestions, no fit
 * labels and no per-member counts (R-19, R-20). Asking to join sends a request; the Founder decides.
 */
export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireViewer('/discover');
  const sp = await searchParams;
  const skill = FOCUS_SKILLS.some((o) => o.value === one(sp.skill)) ? one(sp.skill) : '';
  const weeklyTime = WEEKLY_TIME.some((o) => o.value === one(sp.time)) ? one(sp.time) : '';
  const openOnly = one(sp.full) !== '1';
  const [result, mine] = await Promise.all([loadOpenPods({ skill, weeklyTime, openOnly }), loadMyPods()]);
  const inPod = new Set(mine.kind === 'ready' ? mine.data.pods.map((p) => p.podId) : []);
  const requested = new Set(mine.kind === 'ready' ? mine.data.requests.map((r) => r.podId) : []);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Discover</h1>
        <p className={styles.lead}>Find a Pod to join: a small team of 3 to 6 people working on the same kind of goal.</p>
      </header>

      <section className={styles.panel} aria-labelledby="open-title">
        <h2 id="open-title" className={styles.panelTitle}>
          Pods
        </h2>
        <PodFilters skill={skill} weeklyTime={weeklyTime} openOnly={openOnly} />

        {result.kind !== 'ready' && (
          <ErrorState title="Pods could not be loaded">
            <p>Nothing is lost. Try again shortly.</p>
          </ErrorState>
        )}
        {result.kind === 'ready' && result.data.length === 0 && (
          <EmptyState icon="pods" title="No Pods match">
            <p>Try other filters, or start a Pod yourself.</p>
          </EmptyState>
        )}
        {result.kind === 'ready' && result.data.length > 0 && (
          <ul className={styles.log} data-pod-cards>
            {result.data.map((p) => (
              <li key={p.podId} className={styles.logRow} data-pod-card>
                <h3 className={styles.rowTitle}>{p.name}</h3>
                <p>{p.purpose}</p>
                <p className={styles.muted}>
                  {p.focusSkills.map(skillName).join(', ')} · {weeklyTimeName(p.weeklyTime)} · {rhythmName(p.rhythm)}
                  {p.interests.length > 0 && ` · Interests: ${p.interests.map(interestName).join(', ')}`}
                </p>
                <p className={styles.muted}>
                  {leadTitle(p.lead)}: {p.founder} ·{' '}
                  <StatusChip tone={p.openSeats > 0 ? 'info' : 'neutral'}>
                    {p.openSeats > 0 ? `${p.openSeats} of ${p.seats} seats open` : 'No open seats'}
                  </StatusChip>
                </p>
                {inPod.has(p.podId) ? (
                  <p className={styles.muted}>You are in this Pod.</p>
                ) : requested.has(p.podId) ? (
                  <p className={styles.muted}>You asked to join. The Founder decides.</p>
                ) : (
                  p.openSeats > 0 && <AskToJoin podId={p.podId} podName={p.name} />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="how-title">
        <h2 id="how-title" className={styles.panelTitle}>
          How Pods form
        </h2>
        <ol className={styles.bullets}>
          <li>Browse the Pods here. Use the filters to narrow them down.</li>
          <li>Ask to join one, with a short note to its Founder. The Founder decides who joins.</li>
          <li>Or start your own Pod and become its Founder.</li>
        </ol>
        <ButtonLink href="/pods/new" variant="secondary">
          Start a Pod
        </ButtonLink>
      </section>

      <section className={styles.panel} aria-labelledby="venture-title">
        <h2 id="venture-title" className={styles.panelTitle}>
          Have a venture idea?
        </h2>
        <p className={styles.muted}>
          Propose it to the Guild. If it is accepted, you can build it with a Pod and get feedback and reviews.
        </p>
        <div className={styles.saveRow}>
          <ButtonLink href="/ventures/apply">Apply with a venture</ButtonLink>
          <ButtonLink href="/ventures/applications" variant="secondary">
            My applications
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}
