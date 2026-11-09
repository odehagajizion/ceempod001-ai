import { AppIcon } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, StatusChip, type Tone } from '@/components/ui/Display';
import type { Loaded } from '@/lib/pods';
import { APPLICATION_STATUSES, latestFeedback, type ApplicantApplication } from '@/lib/ventures';
import { fmtDate } from '../projects/ProjectParts';
import { StatusGuide } from './StatusGuide';
import styles from './ventures.module.css';

/** My venture applications: status and the feedback written for the applicant. Never Guild notes. */
export function MyApplicationsScreen({ result }: { result: Loaded<ApplicantApplication[]> }) {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>My applications</h1>
        <p className={styles.lead}>
          Venture applications you sent to the Guild, their status and the feedback you received.
        </p>
        {result.kind !== 'ready' && (
          <p className={styles.notice} data-backend-notice>
            <AppIcon name="info" size={18} />
            <span>
              {result.kind === 'signed-out'
                ? 'Accounts are not open yet, so there are no applications to show. Nothing on this page is sample data.'
                : 'Applications are not connected yet, so yours cannot be shown.'}
            </span>
          </p>
        )}
        <div className={styles.actions}>
          <ButtonLink href="/ventures/apply">Apply with a venture</ButtonLink>
        </div>
      </header>

      {result.kind === 'ready' &&
        (result.data.length === 0 ? (
          <EmptyState
            icon="list"
            title="No applications yet"
            action={<ButtonLink href="/ventures/apply">Apply with a venture</ButtonLink>}
          >
            <p>Have an idea you want to build with others? Apply and the Guild will review it.</p>
          </EmptyState>
        ) : (
          <ul className={styles.list} aria-label="Your applications">
            {result.data.map((a) => {
              const s = APPLICATION_STATUSES[a.status];
              const fb = latestFeedback(a);
              return (
                <li key={a.id} className={styles.card}>
                  <div className={styles.cardHead}>
                    <h2 className={styles.cardTitle}>{a.name}</h2>
                    <StatusChip tone={s.tone as Tone} icon={null}>
                      {s.label}
                    </StatusChip>
                  </div>
                  <p>{a.summary}</p>
                  <p className={styles.muted}>
                    Submitted {fmtDate(a.submittedAt)}. {s.body}
                  </p>
                  {fb && (
                    <div className={styles.feedback}>
                      <h3 className={styles.feedbackTitle}>Feedback from the Guild</h3>
                      <p>{fb.feedback}</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ))}

      <StatusGuide />
    </div>
  );
}
