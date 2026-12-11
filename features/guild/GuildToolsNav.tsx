import Link from 'next/link';
import styles from '../account/settings.module.css';

const TOOLS = [
  { href: '/guild/assign', label: 'Assign reviewers' },
  { href: '/guild/safety', label: 'Safety reports' },
  { href: '/guild/people', label: 'Guild people' },
  { href: '/guild/pods', label: 'Pods without a Founder' },
  { href: '/guild/closures', label: 'Account closures' },
] as const;

/** P-5: the Guild lead's tools, side by side. Shown only to a Guild lead (the pages check again). */
export function GuildToolsNav({
  roles,
  current,
}: {
  roles: readonly string[];
  current: (typeof TOOLS)[number]['href'];
}) {
  if (!roles.includes('guild_lead')) return null;
  return (
    <nav aria-label="Guild tools" className={styles.saveRow} data-guild-tools>
      {TOOLS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          aria-current={t.href === current ? 'page' : undefined}
          className={styles.tabLink}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
