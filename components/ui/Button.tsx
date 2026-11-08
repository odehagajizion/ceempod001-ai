import Link from 'next/link';
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';
import styles from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'md' | 'lg';

interface Common {
  variant?: Variant;
  size?: Size;
  /** Stretch to the container width (mobile primary actions). */
  block?: boolean;
  children: ReactNode;
}

function cx(variant: Variant, size: Size, block?: boolean, extra?: string) {
  return [styles.btn, styles[variant], styles[size], block ? styles.block : '', extra ?? ''].filter(Boolean).join(' ');
}

/**
 * Button. Minimum height 44 px (md) or 52 px (lg, matches the landing page).
 * `loading` keeps the label visible, sets aria-busy and disables the button; announce the outcome
 * with a LiveRegion, not by changing the label alone.
 */
export function Button({
  variant = 'primary', size = 'md', block, loading, className, children, type = 'button', disabled, ...rest
}: Common & { loading?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={cx(variant, size, block, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <span className={styles.spinner} aria-hidden="true" />}
      {children}
    </button>
  );
}

/** A link styled as a button (navigation, not an action). */
export function ButtonLink({ variant = 'primary', size = 'md', block, className, children, ...rest }: Common & ComponentProps<typeof Link>) {
  return (
    <Link className={cx(variant, size, block, className)} {...rest}>
      {children}
    </Link>
  );
}
