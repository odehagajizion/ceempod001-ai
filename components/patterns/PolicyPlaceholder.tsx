import type { ReactNode } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import styles from './patterns.module.css';

type Kind = 'unresolved' | 'legal' | 'operations' | 'pending';

const LABEL: Record<Kind, string> = {
  unresolved: 'Policy not decided',
  legal: 'Awaiting legal and safety review',
  operations: 'Operating decision pending',
  // Decided and approved, but not built into the product yet (for example the L2 age declaration).
  pending: 'Not built yet',
};

/**
 * Marks a place where behaviour depends on a decision that has not been made (handoff §6, §8.13:
 * "any behaviour for an [UNRESOLVED] item beyond a clearly marked placeholder" must not be built).
 * Renders no controls: it never pretends the behaviour exists.
 */
export function PolicyPlaceholder({
  kind,
  topic,
  reference,
  children,
}: {
  kind: Kind;
  /** What is undecided, e.g. "Minimum age and under-18 handling". */
  topic: string;
  /** Where the decision is tracked, e.g. "Design handoff rev 3, §6". */
  reference: string;
  children?: ReactNode;
}) {
  return (
    <aside className={styles.placeholder} aria-label={`${LABEL[kind]}: ${topic}`}>
      <p className={styles.placeholderBadge}>
        <AppIcon name="info" size={16} />
        {LABEL[kind]}
      </p>
      <p className={styles.placeholderTopic}>{topic}</p>
      {children && <div className={styles.placeholderBody}>{children}</div>}
      <p className={styles.placeholderRef}>Tracked in: {reference}</p>
    </aside>
  );
}

/** The reviewer-operations placeholder shown in the review screen (handoff §6: reviewer recruitment, training,
 *  qualification, supervision and removal from reviewing duties are unresolved). */
export function ReviewerOpsPlaceholder() {
  return (
    <PolicyPlaceholder
      kind="operations"
      topic="Reviewer recruitment, training, qualification, supervision and removal from reviewing duties"
      reference="Design handoff rev 3, §6 (unresolved operating decisions)"
    >
      <p>
        How reviewers are chosen and supported has not been decided. This screen does not describe
        or imply a process.
      </p>
    </PolicyPlaceholder>
  );
}
