import Link from 'next/link';
import { PolicyPlaceholder, ReviewerOpsPlaceholder } from '@/components/patterns/PolicyPlaceholder';
import { AppIcon } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState, StatusChip, type Tone } from '@/components/ui/Display';
import { labelOf } from '@/lib/pods';
import type { Role } from '@/lib/routes';
import {
  APPLICATION_STATUSES,
  AREA_OPTIONS,
  STAGE_OPTIONS,
  SUPPORT_OPTIONS,
  TEAM_OPTIONS,
  CONFLICT_NAMES,
  guildCan,
  statusCounts,
  type ApplicationStatus,
  type GuildApplication,
  type GuildLoaded,
  type QueueItem,
} from '@/lib/ventures';
import { fmtDate } from '../projects/ProjectParts';
import styles from '../ventures/ventures.module.css';
import { ConfidentialNotes, DecisionPanel, StartReview } from './GuildActions';

/** Signed-out, permission-denied and could-not-load states for every Guild page. */
export function GuildGate({
  title,
  result,
}: {
  title: string;
  result: Exclude<GuildLoaded<unknown>, { kind: 'ready' } | { kind: 'not-found' }>;
}) {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      {result.kind === 'not-connected' || result.kind === 'unavailable' ? (
        <ErrorState title="Guild data could not be loaded">
          <p>Applications could not be loaded just now. Nothing is lost; try again shortly.</p>
        </ErrorState>
      ) : (
        <div className={styles.denied} data-backend-notice>
          <span className={styles.deniedIcon} aria-hidden="true">
            <AppIcon name="shield" size={24} />
          </span>
          <h2 className={styles.panelTitle}>
            {result.kind === 'signed-out'
              ? 'Sign in with a Guild role'
              : 'You need a Guild role to see this'}
          </h2>
          <p>
            This area is for Guild members who review applications. Guild roles are separate from
            your account and are granted individually.{' '}
            {result.kind === 'signed-out' ? 'Sign in first.' : ''}
          </p>
          <PolicyPlaceholder
            kind="operations"
            topic="How Guild roles are granted and removed"
            reference="Phase 2B readiness plan, GAP-13"
          >
            <p>
              Who grants Guild roles, and how, has not been decided. There is no way to request a
              role here.
            </p>
          </PolicyPlaceholder>
          <ButtonLink href="/home" variant="secondary">
            Back to Home
          </ButtonLink>
        </div>
      )}
    </div>
  );
}

/** The Guild application queue (/guild). Counts come only from the records given. */
export function GuildQueue({ apps, roles }: { apps: QueueItem[]; roles: readonly Role[] }) {
  const counts = statusCounts(apps);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Guild: applications</h1>
        <p className={styles.lead}>
          Venture applications waiting for review, and decisions already made.
        </p>
        <p className={styles.muted}>
          Your access:{' '}
          {guildCan(roles, 'decide')
            ? 'review, notes and decisions'
            : 'review and notes; Guild leads record decisions'}
          .
        </p>
      </header>
      <section className={styles.block} aria-labelledby="queue-title">
        <h2 id="queue-title" className={styles.blockTitle}>
          Queue
        </h2>
        <ul className={styles.counts} aria-label="Applications by status">
          {(Object.keys(counts) as ApplicationStatus[]).map((s) => (
            <li key={s}>
              <span className={styles.countNum}>{counts[s]}</span> {APPLICATION_STATUSES[s].label}
            </li>
          ))}
        </ul>
        {apps.length === 0 ? (
          <EmptyState icon="list" title="No applications in the queue" headingLevel={3}>
            <p>New venture applications appear here when members submit them.</p>
          </EmptyState>
        ) : (
          <ul className={styles.list}>
            {apps.map((a) => (
              <li key={a.id} className={styles.card}>
                <div className={styles.cardHead}>
                  <h3 className={styles.cardTitle}>
                    {a.conflict ? (
                      <>Application V-{a.ref}</>
                    ) : (
                      <Link href={`/guild/applications/${a.id}`} className={styles.cardLink}>
                        {a.name}
                      </Link>
                    )}
                  </h3>
                  <StatusChip tone={APPLICATION_STATUSES[a.status].tone as Tone} icon={null}>
                    {APPLICATION_STATUSES[a.status].label}
                  </StatusChip>
                </div>
                {a.conflict ? (
                  <p className={styles.muted}>
                    Hidden from you: it is from{' '}
                    {CONFLICT_NAMES[a.conflict] ?? 'someone you are linked to'}. Another Guild
                    member reviews it.
                  </p>
                ) : (
                  <>
                    <p>{a.summary}</p>
                    <p className={styles.muted}>
                      V-{a.ref} · submitted {fmtDate(a.submittedAt)}
                    </p>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={styles.block} aria-labelledby="later-title">
        <h2 id="later-title" className={styles.blockTitle}>
          Not available yet
        </h2>
        <PolicyPlaceholder
          kind="unresolved"
          topic="Command Centre measures and their scope"
          reference="Phase 2B readiness plan, GAP-07"
        >
          <p>What Guild analytics are scoped by has not been decided. No measures are shown.</p>
        </PolicyPlaceholder>
        <PolicyPlaceholder
          kind="unresolved"
          topic="Removing or pausing a member"
          reference="Phase 2B readiness plan, GAP-08"
        >
          <p>
            The process (notice, appeal, second approver) has not been decided, so there is no way
            to remove or pause a member here.
          </p>
        </PolicyPlaceholder>
      </section>
    </div>
  );
}

/** One application under review: the applicant's answers, history, confidential notes and the decision. */
export function GuildApplicationReview({
  app,
  roles,
}: {
  app: GuildApplication;
  roles: readonly Role[];
}) {
  const d = app.draft;
  const rows: [string, string][] = [
    ['Summary', d.summary],
    ['Areas', d.areas.map((a) => labelOf(AREA_OPTIONS, a)).join(', ')],
    ['Problem', d.problem],
    ['Approach', d.approach],
    ['Stage', labelOf(STAGE_OPTIONS, d.stage)],
    ['Team', labelOf(TEAM_OPTIONS, d.team)],
    ['Support wanted', d.support.map((s) => labelOf(SUPPORT_OPTIONS, s)).join(', ')],
  ];
  const links = d.links.map((l) => l.trim()).filter(Boolean);
  // A record from the database carries canDecide; the design preview does not, and its panels never send.
  const live = app.canDecide !== undefined;
  const decided = app.status === 'accepted' || app.status === 'declined';
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <p className={styles.kicker}>Guild review</p>
        <h1 className={styles.title}>{app.name}</h1>
        <p className={styles.muted}>
          {app.applicantName} · submitted {fmtDate(app.submittedAt)} ·{' '}
          <StatusChip tone={APPLICATION_STATUSES[app.status].tone as Tone} icon={null}>
            {APPLICATION_STATUSES[app.status].label}
          </StatusChip>
        </p>
      </header>
      <div className={styles.reviewGrid}>
        <section className={styles.panel} aria-labelledby="answers-title">
          <h2 id="answers-title" className={styles.panelTitle}>
            Application
          </h2>
          <dl className={styles.answers}>
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className={styles.wrapText}>{v}</dd>
              </div>
            ))}
            <div>
              <dt>Links</dt>
              <dd>
                {links.length === 0
                  ? 'None'
                  : links.map((l) => (
                      <a
                        key={l}
                        href={l}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className={styles.extLink}
                      >
                        {l}
                        <span className="cp-visually-hidden"> (opens in a new tab)</span>
                      </a>
                    ))}
              </dd>
            </div>
          </dl>
          <h3 className={styles.feedbackTitle}>History</h3>
          <ol className={styles.history}>
            {app.history.map((h) => (
              <li key={h.id}>
                <strong>{APPLICATION_STATUSES[h.status].label}</strong> ·{' '}
                <time dateTime={h.at}>{fmtDate(h.at)}</time>
                {h.feedback && <p className={styles.wrapText}>Feedback sent: {h.feedback}</p>}
              </li>
            ))}
          </ol>
        </section>
        <div className={styles.side}>
          {live && app.status === 'submitted' && <StartReview applicationId={app.id} />}
          {decided ? (
            <section className={styles.panel} aria-labelledby="decision-title">
              <h2 id="decision-title" className={styles.panelTitle}>
                Decision
              </h2>
              <p className={styles.muted} role="status">
                Decided: {APPLICATION_STATUSES[app.status].label}. A recorded decision cannot be
                changed here.
              </p>
            </section>
          ) : live && app.status === 'changes-requested' ? (
            <section className={styles.panel} aria-labelledby="decision-title">
              <h2 id="decision-title" className={styles.panelTitle}>
                Decision
              </h2>
              <p className={styles.muted} role="status">
                Waiting for the applicant: changes were requested. The application comes back to the
                queue when they resubmit it.
              </p>
            </section>
          ) : (live ? app.canDecide : guildCan(roles, 'decide')) ? (
            <DecisionPanel applicationName={app.name} applicationId={live ? app.id : undefined} />
          ) : (
            <section className={styles.panel} aria-labelledby="decision-title">
              <h2 id="decision-title" className={styles.panelTitle}>
                Decision
              </h2>
              <p className={styles.muted}>
                Guild leads record decisions. Add a confidential note with your recommendation.
              </p>
            </section>
          )}
          <ConfidentialNotes
            notes={app.confidentialNotes}
            canWrite={!decided && guildCan(roles, 'write-note')}
            applicationId={live ? app.id : undefined}
          />
          <ReviewerOpsPlaceholder />
        </div>
      </div>
    </div>
  );
}
