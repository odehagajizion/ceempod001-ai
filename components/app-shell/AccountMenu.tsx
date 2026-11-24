'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { signOutAction } from '@/features/account/actions';
import { ACCOUNT_NAV, ROUTES } from '@/lib/routes';
import styles from './AppShell.module.css';

const ICONS = { profile: 'user', settings: 'menu', privacy: 'lock', security: 'shield', settingsLegal: 'list', accessLog: 'list', notices: 'bell', help: 'info' } as const;

/**
 * Account menu: a disclosure (button + list of links), not an ARIA menu, so it works with normal
 * Tab navigation. Closes on Escape (focus returns to the button), outside click, and choosing a link.
 * Placement of these entries is provisional (readiness plan GAP-09).
 */
export function AccountMenu({
  email,
  showGuild,
  showReviews = false,
}: {
  email?: string;
  showGuild: boolean;
  /** Reviewer role holders (D2): their review queue. */
  showReviews?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const listId = useId();
  const pathname = usePathname();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    const onClick = (e: MouseEvent) => { if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('click', onClick); };
  }, [open]);

  return (
    <div className={styles.account} ref={wrap}>
      <button
        ref={button}
        type="button"
        className={styles.accountButton}
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        <AppIcon name="user" />
        <span className={styles.accountLabel}>Account</span>
        <AppIcon name="chevronDown" size={16} />
      </button>
      <div id={listId} className={styles.accountPanel} hidden={!open}>
        <p className={styles.accountState}>{email ? <>Signed in as <strong className={styles.accountEmail}>{email}</strong></> : 'Signed in'}</p>
        <ul className={styles.accountList}>
          {ACCOUNT_NAV.map((key) => (
            <li key={key}>
              <Link href={ROUTES[key].href} className={styles.accountLink} onClick={() => setOpen(false)} aria-current={pathname === ROUTES[key].href ? 'page' : undefined}>
                <AppIcon name={ICONS[key]} size={18} />
                {ROUTES[key].title}
              </Link>
            </li>
          ))}
          {showReviews && (
            <li>
              <Link href={ROUTES.reviewQueue.href} className={styles.accountLink} onClick={() => setOpen(false)}>
                <AppIcon name="check" size={18} />
                {ROUTES.reviewQueue.title}
              </Link>
            </li>
          )}
          {showGuild && (
            <li>
              <Link href={ROUTES.guild.href} className={styles.accountLink} onClick={() => setOpen(false)}>
                <AppIcon name="shield" size={18} />
                {ROUTES.guild.title}
              </Link>
            </li>
          )}
        </ul>
        <form action={signOutAction} className={styles.signOut}>
          <button type="submit" className={styles.accountLink}>
            <AppIcon name="arrowRight" size={18} />
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
