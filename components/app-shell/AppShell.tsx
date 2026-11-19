import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/Logo';
import { LiveRegionProvider } from '@/components/ui/LiveRegion';
import { GUILD_ROLES, PRIMARY_NAV, ROUTES } from '@/lib/routes';
import type { Viewer } from '@/lib/viewer';
import { AccountMenu } from './AccountMenu';
import { PrimaryNav, type NavItem } from './PrimaryNav';
import styles from './AppShell.module.css';

const ICONS = { appHome: 'home', learn: 'learn', discover: 'discover', pods: 'pods', inbox: 'inbox' } as const;

/**
 * The one application shell (handoff rev 3 §1, §8.9): five destinations, rendered as a sidebar on
 * desktop (≥1024 px), an icon rail on tablet (600–1023 px) and a bottom tab bar on phones (<600 px),
 * from the same component. The Guild entry appears only for Guild roles (none exist before batch B2).
 */
export function AppShell({ viewer, children }: { viewer: Viewer; children: ReactNode }) {
  const items: NavItem[] = PRIMARY_NAV.map((key) => ({ href: ROUTES[key].href, label: ROUTES[key].title, icon: ICONS[key] }));
  const showGuild = viewer.roles.some((r) => (GUILD_ROLES as readonly string[]).includes(r));
  const showReviews = viewer.roles.includes('reviewer');

  return (
    <div className={styles.shell}>
      <a className={styles.skip} href="#app-main">Skip to main content</a>

      <header className={styles.top}>
        <Link href="/home" className={styles.logo} aria-label="Ceempod home">
          <Logo tone="light" />
        </Link>
        <p className={styles.notice}>Preview: your account works; Pods, projects and other saved data are not connected yet.</p>
        <AccountMenu email={viewer.email} showGuild={showGuild} showReviews={showReviews} />
      </header>

      <PrimaryNav items={items} />

      <LiveRegionProvider>
        <main id="app-main" tabIndex={-1} className={styles.main}>
          {/* Same notice as the top bar, shown here where the top bar has no room (tablet and phone). */}
          <p className={styles.noticeCompact}>Preview: your account works; Pods, projects and other saved data are not connected yet.</p>
          {children}
        </main>
      </LiveRegionProvider>
    </div>
  );
}
