import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/Logo';
import { APP_NAV, ROUTES } from '@/lib/routes';
import styles from './AppShell.module.css';

/**
 * Layout frame for the future signed-in application. It has no authentication:
 * anyone can open these pages, and they contain only placeholder states.
 * An auth guard is added in Phase 3 (see PHASE_1_IMPLEMENTATION_REPORT.md).
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#app-main">Skip to main content</a>
      <header className={styles.top}>
        <Link href="/" className={styles.logo} aria-label="Ceempod home"><Logo tone="light" /></Link>
        <p className={styles.notice}>Preview of the app structure. Nothing here is functional yet.</p>
      </header>
      <div className={styles.body}>
        <nav className={styles.side} aria-label="Application">
          <ul>
            {APP_NAV.map((key) => (
              <li key={key}><Link href={ROUTES[key].href}>{ROUTES[key].title}</Link></li>
            ))}
          </ul>
        </nav>
        <main id="app-main" tabIndex={-1} className={styles.main}>{children}</main>
      </div>
    </div>
  );
}
