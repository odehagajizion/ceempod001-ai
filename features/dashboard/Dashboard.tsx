import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppIcon, type AppIconName } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { nextSteps, percent, type DashboardData, type DashboardResult } from '@/lib/dashboard';
import styles from './dashboard.module.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});
const fmt = (iso: string, f: Intl.DateTimeFormat) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : f.format(d);
};

/** The personal dashboard at /home: every state of the result from getDashboard. */
export function DashboardScreen({
  result,
  onboardingComplete,
}: {
  result: DashboardResult;
  /** From the member's own record (C2); undefined when unknown, which keeps the setup prompt. */
  onboardingComplete?: boolean;
}) {
  if (result.kind === 'signed-out') return <StartDashboard signedIn={false} />;
  if (result.kind === 'not-connected')
    return <StartDashboard signedIn onboardingComplete={onboardingComplete === true} />;
  if (result.kind === 'unavailable')
    return (
      <section className={styles.page} aria-labelledby="home-title">
        <h1 id="home-title" className={styles.title}>
          Home
        </h1>
        <ErrorState title="Your dashboard could not be loaded">
          <p>We could not reach your Pods and projects. Nothing is lost. Try again in a moment.</p>
        </ErrorState>
      </section>
    );
  return <DashboardView data={result.data} />;
}

/* ---------------------------------------------------------------- signed out: the start of the journey */

const JOURNEY: {
  title: string;
  body: string;
  href: string;
  action: string;
  icon: AppIconName;
  note?: string;
}[] = [
  {
    title: 'Create your account',
    body: 'One account for everyone, whether you are learning, building or both.',
    href: '/sign-up',
    action: 'Create account',
    icon: 'user',
  },
  {
    title: 'Set up your profile',
    body: 'Tell us what you want to work on and how much time you have. It stays private.',
    href: '/onboarding',
    action: 'Start setup',
    icon: 'list',
  },
  {
    title: 'Find a Pod',
    body: 'Join a small team working toward the same kind of goal.',
    href: '/discover',
    action: 'Explore Discover',
    icon: 'pods',
  },
  {
    title: 'Build something real',
    body: 'Work on a shared project, take on tasks and get feedback on your work.',
    href: '/pods',
    action: 'See My Pods',
    icon: 'learn',
  },
];

const SECTIONS: { title: string; body: string; icon: AppIconName }[] = [
  { title: 'Your Pods', body: 'The teams you belong to and your role in each.', icon: 'pods' },
  {
    title: 'Projects',
    body: 'What each Pod is building and the stage it has reached.',
    icon: 'learn',
  },
  { title: 'Assigned to you', body: 'Tasks waiting for you, with due dates.', icon: 'check' },
  { title: 'Coming up', body: 'Check-ins, reviews and deadlines.', icon: 'clock' },
  {
    title: 'Recent activity',
    body: 'What changed in your Pods since you last looked.',
    icon: 'history',
  },
  {
    title: 'Progress',
    body: 'How far your projects and goals have come, from real records.',
    icon: 'list',
  },
];

/** Before there is anything personal to show: signed out, or signed in while data is not connected. */
function StartDashboard({
  signedIn,
  onboardingComplete = false,
}: {
  signedIn: boolean;
  onboardingComplete?: boolean;
}) {
  // Signed in: no "create account"; after onboarding (C2), no setup step either. Until then, a soft prompt
  // to finish setting up (C-11): never a forced redirect.
  const journey = (signedIn ? JOURNEY.filter((s) => s.href !== '/sign-up') : JOURNEY)
    .filter((s) => !(onboardingComplete && s.href === '/onboarding'))
    .map((s) =>
      signedIn && s.href === '/onboarding'
        ? {
            ...s,
            title: 'Finish setting up',
            body: 'Your answers are saved as you go. Pick up where you left off.',
            action: 'Continue setup',
          }
        : s,
    );
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="home-title">
        <h1 id="home-title" className={styles.title}>
          Welcome to Ceempod
        </h1>
        <p className={styles.lead}>
          Learn and build together in small teams called Pods.{' '}
          {signedIn
            ? 'This page will bring together your Pod, your projects and what needs you next.'
            : 'When you are signed in, this page brings together your Pod, your projects and what needs you next.'}
        </p>
        <p className={styles.notice} data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>
            {signedIn
              ? 'You are signed in. Pods, projects and activity are not connected yet, so there is nothing personal to show here.'
              : 'Sign in to see your own Pods and projects.'}{' '}
            Nothing on this page is sample data.
          </span>
        </p>
        <div className={styles.heroActions}>
          {onboardingComplete ? (
            <ButtonLink href="/profile">See your profile</ButtonLink>
          ) : (
            <ButtonLink href="/onboarding">
              {signedIn ? 'Finish setting up' : 'Set up your profile'}
            </ButtonLink>
          )}
          {signedIn ? (
            <ButtonLink href="/discover" variant="secondary">
              Explore Discover
            </ButtonLink>
          ) : (
            <ButtonLink href="/sign-in" variant="secondary">
              Sign in
            </ButtonLink>
          )}
        </div>
      </section>

      <section aria-labelledby="journey-title" className={styles.block}>
        <h2 id="journey-title" className={styles.blockTitle}>
          How to get started
        </h2>
        <ol className={styles.journey}>
          {journey.map((s, i) => (
            <li key={s.href} className={styles.journeyItem}>
              <span className={styles.journeyNum} aria-hidden="true">
                {i + 1}
              </span>
              <div className={styles.journeyBody}>
                <h3 className={styles.itemTitle}>
                  <AppIcon name={s.icon} size={18} />
                  {s.title}
                </h3>
                <p>{s.body}</p>
                {s.note && <StatusChip tone="warning">{s.note}</StatusChip>}
              </div>
              <Link href={s.href} className={styles.journeyLink}>
                {s.action}
                <AppIcon name="arrowRight" size={16} />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="sections-title" className={styles.block}>
        <h2 id="sections-title" className={styles.blockTitle}>
          What your dashboard will show
        </h2>
        <ul className={styles.preview}>
          {SECTIONS.map((s) => (
            <li key={s.title} className={styles.previewItem}>
              <AppIcon name={s.icon} size={20} />
              <div>
                <h3 className={styles.itemTitle}>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- signed in */

function Panel({
  id,
  title,
  children,
  action,
}: {
  id: string;
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className={styles.panel} aria-labelledby={id}>
      <div className={styles.panelHead}>
        <h2 id={id} className={styles.panelTitle}>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** The signed-in dashboard. Every section has an empty state; nothing is invented. */
export function DashboardView({ data }: { data: DashboardData }) {
  const steps = nextSteps(data);
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <h1 id="home-title" className={styles.title}>
          Hello, {data.displayName}
        </h1>
        <p className={styles.lead}>
          Here is what is happening in your Pods and what needs you next.
        </p>
      </header>

      {steps.length > 0 && (
        <section aria-labelledby="next-title" className={styles.next}>
          <h2 id="next-title" className={styles.blockTitle}>
            Your next steps
          </h2>
          <ol className={styles.nextList}>
            {steps.map((s) => (
              <li key={s.id} className={styles.nextItem}>
                <div>
                  <h3 className={styles.itemTitle}>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
                <ButtonLink href={s.href} variant="secondary">
                  {s.action}
                </ButtonLink>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className={styles.grid}>
        <Panel id="pods-title" title="Your Pods">
          {data.pods.length === 0 ? (
            <EmptyState
              icon="pods"
              title="You are not in a Pod yet"
              headingLevel={3}
              action={<ButtonLink href="/discover">Find a Pod</ButtonLink>}
            >
              <p>Pods are small teams that learn and build together.</p>
            </EmptyState>
          ) : (
            <ul className={styles.list}>
              {data.pods.map((p) => (
                <li key={p.id} className={styles.row}>
                  <span className={styles.rowMain}>{p.name}</span>
                  <span className={styles.rowMeta}>
                    {p.role} · {p.memberCount} {p.memberCount === 1 ? 'member' : 'members'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="projects-title" title="Projects">
          {data.projects.length === 0 ? (
            <EmptyState icon="learn" title="No projects yet" headingLevel={3}>
              <p>Your Pod chooses a project together. It appears here once work starts.</p>
            </EmptyState>
          ) : (
            <ul className={styles.list}>
              {data.projects.map((p) => (
                <li key={p.id} className={styles.row}>
                  <span className={styles.rowMain}>{p.name}</span>
                  <span className={styles.rowMeta}>
                    {p.podName} · <StatusChip tone="info">{p.stage}</StatusChip>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="tasks-title" title="Assigned to you">
          {data.tasks.length === 0 ? (
            <EmptyState icon="check" title="Nothing assigned to you" headingLevel={3}>
              <p>Tasks you take on from your project board appear here.</p>
            </EmptyState>
          ) : (
            <ul className={styles.list}>
              {data.tasks.map((t) => (
                <li key={t.id} className={styles.row}>
                  <span className={styles.rowMain}>{t.title}</span>
                  <span className={styles.rowMeta}>
                    {t.projectName}
                    {t.due && fmt(t.due, dateFormat) ? ` · Due ${fmt(t.due, dateFormat)}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="upcoming-title" title="Coming up">
          {data.upcoming.length === 0 ? (
            <EmptyState icon="clock" title="Nothing scheduled" headingLevel={3}>
              <p>Check-ins, reviews and deadlines appear here.</p>
            </EmptyState>
          ) : (
            <ul className={styles.list}>
              {data.upcoming.map((u) => (
                <li key={u.id} className={styles.row}>
                  <span className={styles.rowMain}>{u.title}</span>
                  <span className={styles.rowMeta}>
                    <time dateTime={u.at}>{fmt(u.at, dateTimeFormat)}</time>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="activity-title" title="Recent activity">
          {data.activity.length === 0 ? (
            <EmptyState icon="history" title="No activity yet" headingLevel={3}>
              <p>Updates from your Pods appear here as they happen.</p>
            </EmptyState>
          ) : (
            <ul className={styles.list}>
              {data.activity.map((a) => (
                <li key={a.id} className={styles.row}>
                  <span className={styles.rowMain}>{a.summary}</span>
                  <span className={styles.rowMeta}>
                    <time dateTime={a.at}>{fmt(a.at, dateTimeFormat)}</time>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="progress-title" title="Progress">
          {data.progress.length === 0 ? (
            <EmptyState icon="list" title="No progress recorded yet" headingLevel={3}>
              <p>Progress comes from finished tasks and reviewed work. It is never estimated.</p>
            </EmptyState>
          ) : (
            <ul className={styles.list}>
              {data.progress.map((p) => {
                const pc = percent(p);
                return (
                  <li key={p.id} className={styles.progressRow}>
                    <span className={styles.rowMain}>{p.label}</span>
                    <span className={styles.rowMeta}>
                      {p.done} of {p.total} done
                    </span>
                    <span className={styles.bar} role="img" aria-label={`${pc}% complete`}>
                      <span className={styles.barFill} style={{ width: `${pc}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
