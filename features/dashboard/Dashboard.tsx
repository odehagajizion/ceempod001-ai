import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppIcon, type AppIconName } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState, Skeleton, StatusChip } from '@/components/ui/Display';
import { nextSteps, type DashboardData, type DashboardResult } from '@/lib/dashboard';
import styles from './dashboard.module.css';

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmt = (iso: string) => {
  const d = new Date(iso);
  return iso && !Number.isNaN(d.getTime()) ? dateFormat.format(d) : '';
};

/** The personal dashboard at /home: every state of the result from getDashboard. */
export function DashboardScreen({ result }: { result: DashboardResult }) {
  if (result.kind === 'signed-out') return <StartDashboard />;
  return <DashboardView data={result.data} />;
}

/* ---------------------------------------------------------------- signed out: the start of the journey */

const JOURNEY: { title: string; body: string; href: string; action: string; icon: AppIconName }[] = [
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
    body: 'Work on your Pod’s tasks together and get feedback on your work.',
    href: '/pods',
    action: 'See My Pods',
    icon: 'learn',
  },
];

/** The sections of the signed-in dashboard, as they really are. */
const SECTIONS: { title: string; body: string; icon: AppIconName }[] = [
  { title: 'Your Pods', body: 'The teams you belong to, your role in each, and your requests to join.', icon: 'pods' },
  { title: 'Assigned to you', body: 'Open tasks you have taken on in your Pods.', icon: 'check' },
  { title: 'Notices', body: 'Updates about your Pods and your reports.', icon: 'inbox' },
  { title: 'Learning', body: 'Your current learning goal and the evidence you have recorded.', icon: 'learn' },
];

/** Signed out: what Ceempod is and how to start. */
function StartDashboard() {
  return (
    <div className={styles.page}>
      <section className={styles.hero} aria-labelledby="home-title">
        <h1 id="home-title" className={styles.title}>
          Welcome to Ceempod
        </h1>
        <p className={styles.lead}>
          Learn and build together in small teams called Pods. When you are signed in, this page brings together
          your Pods, your tasks and what needs you next.
        </p>
        <p className={styles.notice} data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>Sign in to see your own Pods and tasks. Nothing on this page is sample data.</span>
        </p>
        <div className={styles.heroActions}>
          <ButtonLink href="/sign-in">Sign in</ButtonLink>
        </div>
      </section>

      <section aria-labelledby="journey-title" className={styles.block}>
        <h2 id="journey-title" className={styles.blockTitle}>
          How to get started
        </h2>
        <ol className={styles.journey}>
          {JOURNEY.map((s, i) => (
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
          What your dashboard shows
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

function Panel({ id, title, children, action }: { id: string; title: string; children: ReactNode; action?: ReactNode }) {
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

/** One section that could not be read: says so plainly, never shows an empty list in its place. */
function Unavailable({ what, href }: { what: string; href: string }) {
  return (
    <ErrorState
      title={`Your ${what} could not be loaded`}
      headingLevel={3}
      action={
        <ButtonLink href={href} variant="secondary">
          Try again
        </ButtonLink>
      }
    >
      <p>Nothing is lost. Try again in a moment.</p>
    </ErrorState>
  );
}

const more = (href: string, label: string) => (
  <Link href={href} className={styles.journeyLink}>
    {label}
    <AppIcon name="arrowRight" size={16} />
  </Link>
);

/** The signed-in dashboard: the member's own records. Every section has its own empty and error state. */
export function DashboardView({ data }: { data: DashboardData }) {
  const steps = nextSteps(data);
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <h1 id="home-title" className={styles.title}>
          Home
        </h1>
        <p className={styles.lead}>Your Pods, your tasks and what needs you next.</p>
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
        <PodsPanel pods={data.pods} />
        <TasksPanel tasks={data.tasks} hasPods={data.pods.kind === 'ready' && data.pods.data.pods.length > 0} />
        <NoticesPanel notices={data.notices} />
        <LearningPanel learning={data.learning} />
      </div>
    </div>
  );
}

function PodsPanel({ pods }: { pods: DashboardData['pods'] }) {
  return (
    <Panel id="pods-title" title="Your Pods" action={pods.kind === 'ready' && pods.data.pods.length > 0 ? more('/pods', 'My Pods') : undefined}>
      {pods.kind === 'unavailable' ? (
        <Unavailable what="Pods" href="/home" />
      ) : pods.data.pods.length === 0 && pods.data.requests.length === 0 ? (
        <EmptyState
          icon="pods"
          title="You are not in a Pod yet"
          headingLevel={3}
          action={<ButtonLink href="/discover">Find a Pod</ButtonLink>}
        >
          <p>Pods are small teams that learn and build together. Browse open Pods and ask to join one, or start your own.</p>
        </EmptyState>
      ) : (
        <>
          {pods.data.pods.length > 0 && (
            <ul className={styles.list} data-dashboard-pods>
              {pods.data.pods.map((p) => (
                <li key={p.id} className={styles.row}>
                  <Link href={`/pods/${p.id}`} className={styles.rowMain}>
                    {p.name}
                  </Link>
                  <span className={styles.rowMeta}>
                    <StatusChip tone="neutral">{p.role}</StatusChip> {p.members} of {p.seats} seats filled
                    {p.pendingRequests > 0 && (
                      <>
                        {' '}
                        <StatusChip tone="warning">
                          {p.pendingRequests} {p.pendingRequests === 1 ? 'request' : 'requests'} to answer
                        </StatusChip>
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {pods.data.requests.length > 0 && (
            <>
              <h3 className={styles.itemTitle}>Waiting for an answer</h3>
              <ul className={styles.list} data-dashboard-requests>
                {pods.data.requests.map((r) => (
                  <li key={r.id} className={styles.row}>
                    <span className={styles.rowMain}>{r.podName}</span>
                    <span className={styles.rowMeta}>
                      {fmt(r.requestedAt) ? `Asked ${fmt(r.requestedAt)}` : 'Asked to join'}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </Panel>
  );
}

function TasksPanel({ tasks, hasPods }: { tasks: DashboardData['tasks']; hasPods: boolean }) {
  return (
    <Panel id="tasks-title" title="Assigned to you">
      {tasks.kind === 'unavailable' ? (
        <Unavailable what="tasks" href="/home" />
      ) : tasks.data.length === 0 ? (
        <EmptyState icon="check" title="Nothing assigned to you" headingLevel={3}>
          <p>
            {hasPods
              ? 'Tasks you take on in your Pod’s Tasks tab appear here.'
              : 'Once you join a Pod, the tasks you take on appear here.'}
          </p>
        </EmptyState>
      ) : (
        <ul className={styles.list} data-dashboard-tasks>
          {tasks.data.map((t) => (
            <li key={t.id} className={styles.row}>
              <Link href={`/pods/${t.podId}?tab=tasks`} className={styles.rowMain}>
                {t.title}
              </Link>
              <span className={styles.rowMeta}>
                {t.podName} · {t.status}
                {fmt(t.dueOn) ? ` · Due ${fmt(t.dueOn)}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function NoticesPanel({ notices }: { notices: DashboardData['notices'] }) {
  return (
    <Panel id="notices-title" title="Notices">
      {notices.kind === 'unavailable' ? (
        <Unavailable what="notices" href="/home" />
      ) : notices.data.length === 0 ? (
        <EmptyState icon="inbox" title="No notices" headingLevel={3}>
          <p>Updates about your Pods and anything you report appear here.</p>
        </EmptyState>
      ) : (
        <ul className={styles.list} data-dashboard-notices>
          {notices.data.map((n) => (
            <li key={n.id} className={styles.row}>
              <Link href={n.href} className={styles.rowMain}>
                {n.text}
              </Link>
              {fmt(n.at) && (
                <span className={styles.rowMeta}>
                  <time dateTime={n.at}>{fmt(n.at)}</time>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function LearningPanel({ learning }: { learning: DashboardData['learning'] }) {
  return (
    <Panel id="learning-title" title="Learning" action={learning.kind === 'ready' ? more('/learn', 'Learn') : undefined}>
      {learning.kind === 'unavailable' ? (
        <Unavailable what="learning goals" href="/home" />
      ) : learning.kind === 'not-onboarded' ? (
        <EmptyState
          icon="learn"
          title="Finish setting up first"
          headingLevel={3}
          action={<ButtonLink href="/onboarding">Continue setup</ButtonLink>}
        >
          <p>Learning goals open once your account is set up.</p>
        </EmptyState>
      ) : learning.active === null ? (
        <EmptyState
          icon="learn"
          title="No learning goal yet"
          headingLevel={3}
          action={<ButtonLink href="/learn">Set a goal</ButtonLink>}
        >
          <p>
            Choose one skill to work on and record what you make along the way.
            {learning.finished > 0 ? ` You have finished ${learning.finished} ${learning.finished === 1 ? 'goal' : 'goals'} so far.` : ''}
          </p>
        </EmptyState>
      ) : (
        <ul className={styles.list} data-dashboard-learning>
          <li className={styles.row}>
            <span className={styles.rowMain}>{learning.active.title}</span>
            <span className={styles.rowMeta}>
              Current goal · {learning.active.completed} evidence submitted
              {learning.active.drafts > 0 ? ` · ${learning.active.drafts} in draft` : ''}
            </span>
          </li>
          {learning.finished > 0 && (
            <li className={styles.row}>
              <span className={styles.rowMeta}>
                {learning.finished} {learning.finished === 1 ? 'goal' : 'goals'} finished before
              </span>
            </li>
          )}
        </ul>
      )}
    </Panel>
  );
}

/** While /home loads: the page heading at once, and a labelled placeholder for each section. */
export function DashboardLoading() {
  return (
    <div className={styles.page} aria-busy="true">
      <header className={styles.hero}>
        <h1 id="home-title" className={styles.title}>
          Home
        </h1>
        <p className={styles.lead}>Your Pods, your tasks and what needs you next.</p>
      </header>
      <div className={styles.grid}>
        {['Your Pods', 'Assigned to you', 'Notices', 'Learning'].map((t, i) => (
          <Panel key={t} id={`loading-${i}`} title={t}>
            <Skeleton lines={2} label={`Loading ${t.toLowerCase()}`} />
          </Panel>
        ))}
      </div>
    </div>
  );
}
