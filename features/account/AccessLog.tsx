import Link from 'next/link';
import { AppIcon } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/Display';
import { FILTERS, describe, type FilterId } from '@/lib/access-log';
import type { AccessLogResult } from '@/lib/access-log-data';
import { formatInZone } from '@/lib/onboarding';
import styles from './settings.module.css';

const href = (filter: FilterId, before?: string) => {
  const p = new URLSearchParams();
  if (filter !== 'all') p.set('filter', filter);
  if (before) p.set('before', before);
  const q = p.toString();
  return `/settings/access-log${q ? `?${q}` : ''}`;
};

/**
 * The access log (/settings/access-log, C4). Only the member's own entries (the database view decides), newest
 * first, in the member's time zone (UTC until one is set, L-10). Who is "You", "Ceempod (system)" or a role,
 * never a person (L-2). No export or copy (R-11). Server-rendered: filters and paging are plain links.
 */
export function AccessLog({
  result,
  filter,
  timeZone,
  paged,
}: {
  result: AccessLogResult;
  filter: FilterId;
  timeZone?: string;
  paged: boolean;
}) {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Access log</h1>
        <p className={styles.lead}>
          Who viewed or changed information about you, what they could see, and why. You see your own log only.
        </p>
      </header>

      <nav aria-label="Filter the access log">
        <ul className={styles.kinds}>
          {FILTERS.map((f) => (
            <li key={f.id}>
              <Link
                href={href(f.id)}
                className={styles.kind}
                aria-current={f.id === filter ? 'page' : undefined}
                data-filter={f.id}
              >
                {f.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {result.kind === 'unavailable' && (
        <ErrorState title="Your access log could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      )}

      {result.kind === 'ready' && (
        <section className={styles.panel} aria-labelledby="log-entries">
          <h2 id="log-entries" className={styles.panelTitle}>
            {FILTERS.find((f) => f.id === filter)?.label ?? 'All'} entries
          </h2>
          <p className={styles.muted}>
            Newest first · cannot be edited · times in {timeZone ? timeZone.replace(/_/g, ' ') : 'UTC (set your time zone in Privacy settings)'}
          </p>
          {result.entries.length === 0 ? (
            <EmptyState icon="list" title={paged ? 'No older entries' : 'No entries yet'} headingLevel={3}>
              <p>
                {filter === 'all'
                  ? 'Changes you make and access by others will appear here.'
                  : 'Nothing matches this filter yet.'}
              </p>
            </EmptyState>
          ) : (
            <ol className={styles.log} data-access-log>
              {result.entries.map((e) => {
                const d = describe(e);
                return (
                  <li key={e.id} id={`entry-${e.id}`} className={styles.logRow} data-action={e.action} data-actor={e.actor}>
                    <p className={styles.rowTitle}>
                      <span data-who>{d.who}</span>: {d.what}
                      {e.correctsId && (
                        <>
                          {' '}
                          <a href={`#entry-${e.correctsId}`}>(correction of an earlier entry)</a>
                        </>
                      )}
                    </p>
                    {d.detail && <p data-detail>{d.detail}</p>}
                    {d.why && <p className={styles.muted}>Why: {d.why}</p>}
                    <time className={styles.muted} dateTime={e.at} data-when>
                      {formatInZone(e.at, timeZone)}
                    </time>
                  </li>
                );
              })}
            </ol>
          )}
          {result.older && (
            <ButtonLink href={href(filter, result.older)} variant="secondary">
              Show older
            </ButtonLink>
          )}
          {paged && (
            <Link href={href(filter)} className={styles.hubLink}>
              Back to the newest
            </Link>
          )}
        </section>
      )}

      <section className={styles.panel} aria-labelledby="log-how">
        <h2 id="log-how" className={styles.panelTitle}>
          How to read the log
        </h2>
        <ul className={styles.bullets}>
          <li>Your own changes, such as who can see parts of your profile, are listed as “You”.</li>
          <li>
            When someone with a Guild role views your profile, the entry names their role, never the person, and
            lists what they could see.
          </li>
          <li>Role changes show who made them (by role) and the reason they gave.</li>
        </ul>
        <p className={styles.muted}>
          <AppIcon name="lock" size={16} /> Entries cannot be edited or deleted. How long they are kept is still being
          decided. There is no export or copy of the log.
        </p>
        <ButtonLink href="/settings/privacy" variant="ghost">
          Privacy settings
        </ButtonLink>
      </section>
    </div>
  );
}
