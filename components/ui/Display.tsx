import type { ElementType, HTMLAttributes, ReactNode } from 'react';
import { AppIcon, type AppIconName } from './AppIcon';
import styles from './Display.module.css';

/* ---------- StatusChip ---------- */

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

const TONE_ICON: Record<Tone, AppIconName> = {
  neutral: 'clock', info: 'info', success: 'check', warning: 'alert', danger: 'alert',
};

/**
 * A status label. Colour is never the only signal: every chip has visible text and an icon.
 * Example: Completed (neutral) and Reviewed (success) stay visually and textually distinct.
 */
export function StatusChip({ tone = 'neutral', icon, children }: { tone?: Tone; icon?: AppIconName | null; children: ReactNode }) {
  const name = icon === undefined ? TONE_ICON[tone] : icon;
  return (
    <span className={`${styles.chip} ${styles[tone]}`}>
      {name && <AppIcon name={name} size={14} />}
      <span>{children}</span>
    </span>
  );
}

/* ---------- Card ---------- */

export function Card({ as: Tag = 'section', title, headingLevel = 2, actions, children, className, ...rest }: {
  as?: ElementType; title?: ReactNode; headingLevel?: 2 | 3 | 4; actions?: ReactNode; children?: ReactNode;
} & HTMLAttributes<HTMLElement>) {
  const H = `h${headingLevel}` as ElementType;
  return (
    <Tag className={[styles.card, className].filter(Boolean).join(' ')} {...rest}>
      {(title || actions) && (
        <div className={styles.cardHead}>
          {title && <H className={styles.cardTitle}>{title}</H>}
          {actions && <div className={styles.cardActions}>{actions}</div>}
        </div>
      )}
      {children}
    </Tag>
  );
}

/* ---------- Skeleton ---------- */

/** Loading placeholder. Decorative; the container that is loading should carry aria-busy and a text label. */
export function Skeleton({ lines = 3, label = 'Loading' }: { lines?: number; label?: string }) {
  return (
    <div className={styles.skeleton} role="status" aria-live="polite">
      <span className="cp-visually-hidden">{label}…</span>
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className={styles.skLine} style={{ width: `${i === lines - 1 ? 60 : 100 - i * 6}%` }} aria-hidden="true" />
      ))}
    </div>
  );
}

/* ---------- EmptyState / ErrorState ---------- */

export function EmptyState({ icon = 'info', title, children, action, headingLevel = 2 }: {
  icon?: AppIconName; title: string; children?: ReactNode; action?: ReactNode; headingLevel?: 2 | 3;
}) {
  const H = `h${headingLevel}` as ElementType;
  return (
    <div className={styles.state}>
      <span className={styles.stateIcon}><AppIcon name={icon} size={24} /></span>
      <H className={styles.stateTitle}>{title}</H>
      {children && <div className={styles.stateText}>{children}</div>}
      {action && <div className={styles.stateAction}>{action}</div>}
    </div>
  );
}

/** Error state. Says what happened in plain words and offers a next step; never shows raw error details. */
export function ErrorState({ title = 'Something went wrong', children, action, headingLevel = 2 }: {
  title?: string; children?: ReactNode; action?: ReactNode; headingLevel?: 2 | 3;
}) {
  const H = `h${headingLevel}` as ElementType;
  return (
    <div className={`${styles.state} ${styles.stateError}`} role="alert">
      <span className={styles.stateIcon}><AppIcon name="alert" size={24} /></span>
      <H className={styles.stateTitle}>{title}</H>
      {children && <div className={styles.stateText}>{children}</div>}
      {action && <div className={styles.stateAction}>{action}</div>}
    </div>
  );
}

/* ---------- Avatar ---------- */

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('');
}

/** Initials avatar. Pass `decorative` when the name is already shown next to it. */
export function Avatar({ name, size = 40, decorative = false }: { name: string; size?: number; decorative?: boolean }) {
  return (
    <span
      className={styles.avatar}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': name })}
    >
      {initials(name)}
    </span>
  );
}
