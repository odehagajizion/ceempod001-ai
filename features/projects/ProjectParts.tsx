import type { ReactNode } from 'react';
import { AppIcon, type AppIconName } from '@/components/ui/AppIcon';
import { EmptyState, StatusChip } from '@/components/ui/Display';
import type { CheckIn, RepoEvent, Review, milestoneProgress } from '@/lib/projects';
import styles from './projects.module.css';

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});
export const fmtDate = (s: string) => {
  const d = new Date(s.length === 10 ? `${s}T00:00:00Z` : s);
  return Number.isNaN(d.getTime()) ? '' : (s.length === 10 ? dateFmt : dateTimeFmt).format(d);
};

export function Section({
  id,
  title,
  children,
  actions,
}: {
  id: string;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <div className={styles.sectionHead}>
        <h2 id={id} className={styles.sectionTitle}>
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Objectives({ objectives }: { objectives: string[] }) {
  return (
    <ul className={styles.objectives} aria-label="Objectives">
      {objectives.map((o) => (
        <li key={o}>
          <AppIcon name="check" size={18} />
          <span>{o}</span>
        </li>
      ))}
    </ul>
  );
}

/** Milestones with progress from real tasks, and optional per-milestone actions. */
export function MilestoneList({
  progress,
  action,
}: {
  progress: ReturnType<typeof milestoneProgress>;
  action?: (id: string, hasTasks: boolean) => ReactNode;
}) {
  return (
    <ol className={styles.milestones}>
      {progress.map((m) => (
        <li key={m.id} className={styles.milestone}>
          <div className={styles.milestoneHead}>
            <span className={styles.milestoneTitle}>{m.title}</span>
            {m.due && <span className={styles.meta}>Target {fmtDate(m.due)}</span>}
          </div>
          <p className={styles.meta}>
            {m.total === 0 ? 'No tasks yet' : `${m.done} of ${m.total} tasks done`}
          </p>
          <span className={styles.bar} role="img" aria-label={`${m.percent}% of tasks done`}>
            <span className={styles.barFill} style={{ width: `${m.percent}%` }} />
          </span>
          {action?.(m.id, m.total > 0)}
        </li>
      ))}
    </ol>
  );
}

function CollabPanel<T extends { id: string; at: string }>({
  id,
  title,
  icon,
  items,
  emptyTitle,
  offTitle,
  emptyBody,
  render,
}: {
  id: string;
  title: string;
  icon: AppIconName;
  items: T[] | null;
  emptyTitle: string;
  /** Shown when the source is not connected (null items); a full sentence, so grammar is right. */
  offTitle: string;
  emptyBody: string;
  render: (item: T) => ReactNode;
}) {
  return (
    <section className={styles.panel} aria-labelledby={id}>
      <h3 id={id} className={styles.panelTitle}>
        {title}
      </h3>
      {items && items.length > 0 ? (
        <ul className={styles.feed}>
          {items.map((i) => (
            <li key={i.id} className={styles.feedItem}>
              {render(i)}
              <time className={styles.meta} dateTime={i.at}>
                {fmtDate(i.at)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={icon} title={items === null ? offTitle : emptyTitle} headingLevel={3}>
          <p>
            {items === null
              ? 'They appear here when your Pod is connected. Nothing is shown in their place.'
              : emptyBody}
          </p>
        </EmptyState>
      )}
    </section>
  );
}

/**
 * Check-ins, reviews and repository activity. These come from other people and linked tools, so they are
 * shown only from real records; `null` means the source is not connected.
 */
export function Collaboration({
  checkIns,
  reviews,
  repoActivity,
}: {
  checkIns: CheckIn[] | null;
  reviews: Review[] | null;
  repoActivity: RepoEvent[] | null;
}) {
  return (
    <div className={styles.collab}>
      <CollabPanel
        id="collab-checkins"
        title="Check-ins"
        icon="clock"
        items={checkIns}
        emptyTitle="No check-ins yet"
        offTitle="Check-ins are not connected yet"
        emptyBody="Short updates from each member appear here."
        render={(c) => (
          <p>
            <strong>{c.author}</strong>: {c.summary}
          </p>
        )}
      />
      <CollabPanel
        id="collab-reviews"
        title="Reviews"
        icon="check"
        items={reviews}
        emptyTitle="No reviews yet"
        offTitle="Reviews are not connected yet"
        emptyBody="When work moves to In review, a Pod member reviews it here."
        render={(r) => (
          <p>
            {r.taskTitle}{' '}
            <StatusChip tone={r.outcome === 'accepted' ? 'success' : 'warning'} icon={null}>
              {r.outcome === 'accepted' ? 'Accepted' : 'Changes requested'}
            </StatusChip>{' '}
            <span className={styles.meta}>by {r.reviewer}</span>
          </p>
        )}
      />
      <CollabPanel
        id="collab-repo"
        title="Repository activity"
        icon="history"
        items={repoActivity}
        emptyTitle="No repository activity yet"
        offTitle="Repository activity is not connected yet"
        emptyBody="Commits and pull requests from the linked repository appear here."
        render={(e) => <p>{e.summary}</p>}
      />
    </div>
  );
}
