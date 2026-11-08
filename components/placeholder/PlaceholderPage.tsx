import Link from 'next/link';
import { ROUTES, type RouteKey } from '@/lib/routes';
import styles from './PlaceholderPage.module.css';

/**
 * Honest "not built yet" state for a planned route. It must never imply that a feature works:
 * no forms, no buttons that pretend to submit, no sample user data.
 */
export function PlaceholderPage({ route }: { route: RouteKey }) {
  const r = ROUTES[route];
  return (
    <section className={styles.wrap} aria-labelledby="placeholder-title">
      <p className={styles.badge} role="note">
        <span className={styles.dot} aria-hidden="true" />
        Placeholder: not available yet
      </p>
      <h1 id="placeholder-title" className={styles.title}>{r.title}</h1>
      <p className={styles.purpose}>{r.purpose}</p>
      <dl className={styles.facts}>
        <div><dt>Status</dt><dd>Route structure only. No sign-in, data or features are connected.</dd></div>
        {'plannedBatch' in r && <div><dt>Planned</dt><dd>{r.plannedBatch}. Timing depends on decisions still open.</dd></div>}
        <div><dt>Path</dt><dd><code>{r.href}</code></dd></div>
      </dl>
      <p className={styles.back}>
        <Link href="/" className="cp-target-link">Back to the Ceempod home page</Link>
      </p>
    </section>
  );
}
