import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/Logo';
import styles from './auth.module.css';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Public sign-up / sign-in area. Placeholder only: no authentication is implemented. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <Link href="/" className={styles.logo} aria-label="Ceempod home"><Logo tone="light" /></Link>
      </header>
      <main id="main" className={styles.main}>{children}</main>
    </div>
  );
}
