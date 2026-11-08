import { StatusChip } from '@/components/ui/Display';
import { deriveTimeline, type HistoryEntry } from './history-model';
import styles from './patterns.module.css';

/**
 * Append-only history, newest first. Superseded entries stay visible, unchanged, and are marked
 * "Superseded" with a link to the entry that replaced them. Times are shown in the viewer's time zone.
 */
export function HistoryTimeline({ entries, timeZone, title = 'History', headingLevel = 2 }: {
  entries: readonly HistoryEntry[];
  /** IANA time zone of the viewer (stored per member; handoff §8.9). Required so server and client render the same text. */
  timeZone: string;
  title?: string;
  headingLevel?: 2 | 3;
}) {
  const items = deriveTimeline(entries);
  const fmt = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone });
  const H = headingLevel === 3 ? 'h3' : 'h2';
  return (
    <section className={styles.history} aria-label={title}>
      <H className={styles.historyTitle}>{title}</H>
      {items.length === 0 ? (
        <p className={styles.muted}>No history yet.</p>
      ) : (
        <ol className={styles.timeline}>
          {items.map((item) => (
            <li key={item.id} id={`history-${item.id}`} className={`${styles.entry} ${item.supersededBy ? styles.superseded : ''}`}>
              <div className={styles.entryHead}>
                <span className={styles.entryTitle}>{item.title}</span>
                {item.supersededBy && <StatusChip tone="neutral" icon="history">Superseded</StatusChip>}
              </div>
              <p className={styles.meta}>
                <time dateTime={item.at}>{fmt.format(new Date(item.at))}</time> · {item.actor}
              </p>
              {item.detail && <p className={styles.detail}>{item.detail}</p>}
              {item.supersedes && (
                <p className={styles.link}><a className="cp-target-link" href={`#history-${item.supersedes}`}>Replaces an earlier entry</a></p>
              )}
              {item.supersededBy && (
                <p className={styles.link}><a className="cp-target-link" href={`#history-${item.supersededBy}`}>See the entry that replaced this</a></p>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
