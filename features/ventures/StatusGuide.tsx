import { StatusChip, type Tone } from '@/components/ui/Display';
import { APPLICATION_STATUSES, type ApplicationStatus } from '@/lib/ventures';
import styles from './ventures.module.css';

/** How Guild review works, status by status. A description of the process, not data. */
export function StatusGuide({ headingLevel = 2 }: { headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <section className={styles.block} aria-labelledby="guide-title">
      <H id="guide-title" className={styles.blockTitle}>
        What happens after you apply
      </H>
      <ol className={styles.guide}>
        {(Object.keys(APPLICATION_STATUSES) as ApplicationStatus[]).map((s) => (
          <li key={s} className={styles.guideItem}>
            <StatusChip tone={APPLICATION_STATUSES[s].tone as Tone} icon={null}>
              {APPLICATION_STATUSES[s].label}
            </StatusChip>
            <span>{APPLICATION_STATUSES[s].body}</span>
          </li>
        ))}
      </ol>
      <p className={styles.muted}>
        Every decision comes with written feedback for you. The Guild may also keep confidential
        notes; those are never shown on your application.
      </p>
    </section>
  );
}
