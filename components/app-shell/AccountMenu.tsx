'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { ACCOUNT_NAV, ROUTES } from '@/lib/routes';
import styles from './AppShell.module.css';

const ICONS = { profile: 'user', settings: 'menu', privacy: 'lock', accessLog: 'list', notices: 'bell', help: 'info' } as const;

/**
 * Account menu: a disclosure (button + list of links), not an ARIA menu, so it works with normal
 * Tab navigation. Closes on Escape (focus returns to the button), outside click, and choosing a link.
 * Placement of these entries is provisional (readiness plan GAP-09).
 */
export function AccountMenu({ signedIn, showGuild }: { signedIn: boolean; showGuild: boolean }) {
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
        <p className={styles.accountState}>{signedIn ? 'Signed in' : 'Not signed in. Sign-in arrives in a later batch.'}</p>
        <ul className={styles.accountList}>
          {ACCOUNT_NAV.map((key) => (
            <li key={key}>
              <Link href={ROUTES[key].href} className={styles.accountLink} onClick={() => setOpen(false)} aria-current={pathname === ROUTES[key].href ? 'page' : undefined}>
                <AppIcon name={ICONS[key]} size={18} />
                {ROUTES[key].title}
              </Link>
            </li>
          ))}
          {showGuild && (
            <li>
              <Link href={ROUTES.guild.href} className={styles.accountLink} onClick={() => setOpen(false)}>
                <AppIcon name="shield" size={18} />
                {ROUTES.guild.title}
              </Link>
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
