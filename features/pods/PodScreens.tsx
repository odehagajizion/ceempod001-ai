import Link from 'next/link';
import { AppIcon } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, StatusChip } from '@/components/ui/Display';
import {
  AREA_OPTIONS,
  WEEKLY_TIME_OPTIONS,
  labelOf,
  openPlaces,
  type Loaded,
  type Pod,
} from '@/lib/pods';
import { PodWorkspace } from './PodWorkspace';
import styles from './pods.module.css';

/** How Pods form: shown on Discover and My Pods. A description of the process, not data. */
export function HowPodsForm() {
  const steps = [
    {
      title: 'Tell us what you want to work on',
      body: 'Your areas, goal and time help suggest Pods that fit.',
      icon: 'list' as const,
    },
    {
      title: 'Join a Pod or start one',
      body: 'Pods are 3 to 6 people. Suggestions always explain why they fit you.',
      icon: 'pods' as const,
    },
    {
      title: 'Agree roles and pick a project',
      body: 'Each member takes on responsibilities, then the Pod chooses one project together.',
      icon: 'check' as const,
    },
  ];
  return (
    <section className={styles.block} aria-labelledby="how-title">
      <h2 id="how-title" className={styles.blockTitle}>
        How Pods form
      </h2>
      <ol className={styles.how}>
        {steps.map((s, i) => (
          <li key={s.title} className={styles.howItem}>
            <span className={styles.howNum} aria-hidden="true">
              {i + 1}
            </span>
            <div>
              <h3 className={styles.itemTitle}>
                <AppIcon name={s.icon} size={18} />
                {s.title}
              </h3>
              <p>{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------------------------------------------------------------- My Pods (/pods) */

export function MyPodsScreen({ result }: { result: Loaded<Pod[]> }) {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>My Pods</h1>
        <p className={styles.lead}>
          The small teams you learn and build with, and the shared work inside each one.
        </p>
        {result.kind !== 'ready' && (
          <p className={styles.notice} data-backend-notice>
            <AppIcon name="info" size={18} />
            <span>
              {result.kind === 'signed-out'
                ? 'Sign in to see your Pods. Nothing on this page is sample data.'
                : 'Pods are not connected yet, so your Pods cannot be shown.'}
            </span>
          </p>
        )}
        <div className={styles.actions}>
          <ButtonLink href="/discover">Find a Pod</ButtonLink>
          <ButtonLink href="/pods/new" variant="secondary">
            Start a Pod
          </ButtonLink>
        </div>
      </header>

      {result.kind === 'ready' &&
        (result.data.length === 0 ? (
          <EmptyState
            icon="pods"
            title="You are not in a Pod yet"
            action={<ButtonLink href="/discover">Find a Pod</ButtonLink>}
          >
            <p>Join a Pod that fits your goals, or start one and invite others.</p>
          </EmptyState>
        ) : (
          <ul className={styles.cards} aria-label="Your Pods">
            {result.data.map((p) => (
              <li key={p.id} className={styles.card}>
                <h2 className={styles.itemTitle}>
                  <Link href={`/pods/${p.id}`} className={styles.cardLink}>
                    {p.name}
                  </Link>
                </h2>
                <p>{p.purpose}</p>
                <p className={styles.memberMeta}>
                  {p.members.length} of {p.size} members ·{' '}
                  {labelOf(WEEKLY_TIME_OPTIONS, p.weeklyTime)}
                  {openPlaces(p) > 0 ? ` · ${openPlaces(p)} open` : ''}
                </p>
                <ul className={styles.chips} aria-label="Areas">
                  {p.areas.map((a) => (
                    <li key={a}>
                      <StatusChip tone="info" icon={null}>
                        {labelOf(AREA_OPTIONS, a)}
                      </StatusChip>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ))}

      <HowPodsForm />
    </div>
  );
}

/* ---------------------------------------------------------------- one Pod (/pods/[podId]) */

export function PodScreen({ result }: { result: Exclude<Loaded<Pod>, { kind: 'not-found' }> }) {
  if (result.kind === 'ready') return <PodWorkspace pod={result.data} />;
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Pod workspace</h1>
      {result.kind === 'signed-out' ? (
        <>
          <p className={styles.notice} data-backend-notice>
            <AppIcon name="lock" size={18} />
            <span>
              Pod workspaces are open to their members only. Sign in to see yours.
            </span>
          </p>
          <div className={styles.actions}>
            <ButtonLink href="/sign-in">Sign in</ButtonLink>
            <ButtonLink href="/pods" variant="secondary">
              Back to My Pods
            </ButtonLink>
          </div>
        </>
      ) : (
        <>
          <p className={styles.notice} data-backend-notice>
            <AppIcon name="info" size={18} />
            <span>Pods are not connected yet, so this Pod cannot be shown. Nothing is lost.</span>
          </p>
          <div className={styles.actions}>
            <ButtonLink href="/pods">Back to My Pods</ButtonLink>
          </div>
        </>
      )}
    </div>
  );
}
