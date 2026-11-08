'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AppIcon, type AppIconName } from '@/components/ui/AppIcon';
import styles from './AppShell.module.css';

export interface NavItem { href: string; label: string; icon: AppIconName }

/** The five destinations. Same markup at every size; CSS turns it into a sidebar, an icon rail or a tab bar. */
export function PrimaryNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className={styles.nav} aria-label="Main">
      <ul className={styles.navList}>
        {items.map((item) => {
          const current = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link href={item.href} className={styles.navLink} aria-current={current ? 'page' : undefined}>
                <AppIcon name={item.icon} size={22} />
                <span className={styles.navLabel}>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
