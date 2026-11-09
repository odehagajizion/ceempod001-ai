import { AppIcon } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/Display';
import type { Loaded } from '@/lib/pods';
import { boardColumns, milestoneProgress, type Project } from '@/lib/projects';
import { Collaboration, MilestoneList, Objectives, Section } from './ProjectParts';
import styles from './projects.module.css';

/** A Pod's project (/pods/[podId]/project). Shows only the Pod's real project; states otherwise. */
export function ProjectScreen({
  podId,
  result,
}: {
  podId: string;
  result: Exclude<Loaded<Project>, { kind: 'not-found' }>;
}) {
  if (result.kind !== 'ready') {
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Project</h1>
        {result.kind === 'signed-out' ? (
          <>
            <p className={styles.notice} data-backend-notice>
              <AppIcon name="lock" size={18} />
              <span>
                A Pod’s project is open to its members only. Accounts are not open yet, so no one
                can sign in to see one.
              </span>
            </p>
            <div className={styles.actions}>
              <ButtonLink href="/pods/plan">Plan a project</ButtonLink>
              <ButtonLink href={`/pods/${podId}`} variant="secondary">
                Back to the Pod
              </ButtonLink>
            </div>
          </>
        ) : (
          <ErrorState
            title="This project could not be loaded"
            action={<ButtonLink href={`/pods/${podId}`}>Back to the Pod</ButtonLink>}
          >
            <p>Projects are not connected yet. Nothing is lost.</p>
          </ErrorState>
        )}
      </div>
    );
  }

  const p = result.data;
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <p className={styles.kicker}>Project</p>
        <h1 className={styles.title}>{p.name}</h1>
        <Objectives objectives={p.objectives} />
      </header>
      <Section id="milestones-title" title="Milestones">
        <MilestoneList progress={milestoneProgress(p)} />
      </Section>
      <Section id="board-title" title="Work board">
        <div className={styles.board}>
          {boardColumns(p).map((c) => (
            <section key={c.status} className={styles.column} aria-labelledby={`col-${c.status}`}>
              <h3 id={`col-${c.status}`} className={styles.columnTitle}>
                {c.label} <span className={styles.count}>{c.tasks.length}</span>
              </h3>
              {c.tasks.length === 0 ? (
                <p className={styles.columnEmpty}>No tasks</p>
              ) : (
                <ul className={styles.cards}>
                  {c.tasks.map((t) => (
                    <li key={t.id} className={styles.card}>
                      <p className={styles.cardTitle}>{t.title}</p>
                      <p className={styles.meta}>
                        {t.evidence.length} {t.evidence.length === 1 ? 'piece' : 'pieces'} of
                        evidence
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </Section>
      <Section id="collab-title" title="With your Pod">
        <Collaboration checkIns={p.checkIns} reviews={p.reviews} repoActivity={p.repoActivity} />
      </Section>
    </div>
  );
}
