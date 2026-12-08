import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/Logo';
import styles from './FocusedLayout.module.css';

/**
 * Minimal frame without the app navigation, for flows that need full attention:
 * sign up / sign in, onboarding, the 404 page and the public policy pages. The footer links to the policies (L1).
 */
export function FocusedLayout({ children, mainId = 'main' }: { children: ReactNode; mainId?: string }) {
  return (
    <div className={styles.page}>
      <a className={styles.skip} href={`#${mainId}`}>Skip to main content</a>
      <header className={styles.head}>
        <Link href="/" className={styles.logo} aria-label="Ceempod home"><Logo tone="light" /></Link>
      </header>
      <main id={mainId} tabIndex={-1} className={styles.main}>{children}</main>
      <footer className={styles.foot}>
        <Link href="/legal" className={styles.footLink}>Ceempod policies</Link>
      </footer>
    </div>
  );
}
