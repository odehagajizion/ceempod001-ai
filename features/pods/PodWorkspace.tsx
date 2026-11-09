import Link from 'next/link';
import { AppIcon } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { Avatar, EmptyState, StatusChip } from '@/components/ui/Display';
import {
  AREA_OPTIONS,
  PARTICIPATION_LABELS,
  RHYTHM_OPTIONS,
  WEEKLY_TIME_OPTIONS,
  labelOf,
  openPlaces,
  roleCoverage,
  RESPONSIBILITIES,
  type Pod,
} from '@/lib/pods';
import styles from './pods.module.css';

/**
 * The Pod workspace: overview, members and their responsibilities, which responsibilities are covered,
 * and the shared project. It renders only the Pod record it is given. `headingLevel` lets it sit under a
 * page heading (formation preview) or be the page itself (the /pods/[podId] route).
 */
export function PodWorkspace({ pod, headingLevel = 1 }: { pod: Pod; headingLevel?: 1 | 2 }) {
  const H = headingLevel === 1 ? 'h1' : 'h2';
  const S = headingLevel === 1 ? 'h2' : 'h3';
  const coverage = roleCoverage(pod);
  const places = openPlaces(pod);
  const covered = coverage.filter((c) => c.holders.length > 0).length;

  return (
    <div className={styles.workspace}>
      <header className={styles.wsHead}>
        <H className={headingLevel === 1 ? styles.title : styles.wsTitle}>{pod.name}</H>
        <p className={styles.lead}>{pod.purpose}</p>
        <ul className={styles.chips} aria-label="Areas">
          {pod.areas.map((a) => (
            <li key={a}>
              <StatusChip tone="info" icon={null}>
                {labelOf(AREA_OPTIONS, a)}
              </StatusChip>
            </li>
          ))}
        </ul>
        <dl className={styles.facts}>
          <div>
            <dt>Members</dt>
            <dd>
              {pod.members.length} of {pod.size}
            </dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd>{labelOf(WEEKLY_TIME_OPTIONS, pod.weeklyTime)}</dd>
          </div>
          <div>
            <dt>Working style</dt>
            <dd>{labelOf(RHYTHM_OPTIONS, pod.rhythm)}</dd>
          </div>
        </dl>
      </header>

      <div className={styles.wsGrid}>
        <section className={styles.panel} aria-labelledby="ws-members">
          <S id="ws-members" className={styles.panelTitle}>
            Members
          </S>
          <ul className={styles.members}>
            {pod.members.map((m) => (
              <li key={m.id} className={styles.member}>
                <Avatar name={m.name} size={40} decorative />
                <div>
                  <p className={styles.memberName}>
                    {m.name}
                    {m.isYou && m.name !== 'You' && <span className={styles.you}> (you)</span>}
                  </p>
                  <p className={styles.memberMeta}>
                    {[
                      PARTICIPATION_LABELS[m.participation],
                      m.responsibilities.map((r) => labelOf(RESPONSIBILITIES, r)).join(', ') ||
                        'No responsibility yet',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {places > 0 && (
            <p className={styles.places}>
              <AppIcon name="user" size={18} />
              {places} {places === 1 ? 'place' : 'places'} open
            </p>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="ws-roles">
          <S id="ws-roles" className={styles.panelTitle}>
            Responsibilities
          </S>
          <p className={styles.muted}>
            {covered} of {coverage.length} covered. Everyone can hold more than one.
          </p>
          <ul className={styles.roles}>
            {coverage.map((c) => (
              <li key={c.role} className={styles.role}>
                <span className={styles.roleName}>{c.label}</span>
                {c.holders.length > 0 ? (
                  <StatusChip tone="success" icon="check">
                    {c.holders.join(', ')}
                  </StatusChip>
                ) : (
                  <StatusChip tone="warning" icon={null}>
                    Open
                  </StatusChip>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className={`${styles.panel} ${styles.wide}`} aria-labelledby="ws-project">
          <S id="ws-project" className={styles.panelTitle}>
            Shared project
          </S>
          {pod.project ? (
            <p className={styles.row}>
              <Link href={`/pods/${pod.id}/project`} className={styles.cardLink}>
                {pod.project.name}
              </Link>
              <StatusChip tone="info">{pod.project.stage}</StatusChip>
            </p>
          ) : (
            <EmptyState
              icon="learn"
              title="No project chosen yet"
              headingLevel={3}
              // The formation preview (heading level 2) offers no link: leaving would discard the unsaved Pod.
              action={
                headingLevel === 1 ? (
                  <ButtonLink href="/pods/plan">Plan a project</ButtonLink>
                ) : undefined
              }
            >
              <p>
                Once the Pod has members, you choose one project together. Its objectives, board and
                reviews live here.
              </p>
            </EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}
