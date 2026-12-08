import { AppIcon } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, StatusChip, type Tone } from '@/components/ui/Display';
import {
  APPLICATION_STATUSES,
  latestFeedback,
  type ApplicantApplication,
  type GuildLoaded,
} from '@/lib/ventures';
import { fmtDate } from '../projects/ProjectParts';
import { StatusGuide } from './StatusGuide';
import styles from './ventures.module.css';

const OPEN = new Set(['submitted', 'in-review', 'changes-requested']);

/** My venture applications (E1): status, history and the feedback written for the applicant. Never Guild notes. */
export function MyApplicationsScreen({
  result,
  sent = false,
}: {
  result: GuildLoaded<ApplicantApplication[]>;
  sent?: boolean;
}) {
  const hasOpen = result.kind === 'ready' && result.data.some((a) => OPEN.has(a.status));
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>My applications</h1>
        <p className={styles.lead}>
          Venture applications you sent to the Guild, their status and the feedback you received.
        </p>
        {sent && result.kind === 'ready' && (
          <p className={styles.notice} role="status">
            <AppIcon name="check" size={18} />
            <span>Application sent to the Guild. You will see its status and feedback here.</span>
          </p>
        )}
        {result.kind !== 'ready' && (
          <p className={styles.notice} data-backend-notice>
            <AppIcon name="info" size={18} />
            <span>
              {result.kind === 'signed-out'
                ? 'Sign in to see your applications. Nothing on this page is sample data.'
                : 'Your applications could not be loaded just now. Nothing is lost; try again shortly.'}
            </span>
          </p>
        )}
        {!hasOpen && (
          <div className={styles.actions}>
            <ButtonLink href="/ventures/apply">Apply with a venture</ButtonLink>
          </div>
        )}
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
                    {a.ref ? `V-${a.ref} · ` : ''}Submitted {fmtDate(a.submittedAt)}. {s.body}
                  </p>
                  {fb && (
                    <div className={styles.feedback}>
                      <h3 className={styles.feedbackTitle}>Feedback from the Guild</h3>
                      <p className={styles.wrapText}>{fb.feedback}</p>
                    </div>
                  )}
                  {a.status === 'changes-requested' && (
                    <div className={styles.actions}>
                      <ButtonLink href="/ventures/apply">Update and resubmit</ButtonLink>
                    </div>
                  )}
                  {a.status === 'accepted' && (
                    <div className={styles.actions}>
                      <ButtonLink href="/pods/new" variant="secondary">
                        Start a Pod for it
                      </ButtonLink>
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
