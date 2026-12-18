import type { Metadata } from 'next';
import { DashboardView } from '@/features/dashboard/Dashboard';
import styles from '@/features/design-system/design.module.css';
import type { DashboardData } from '@/lib/dashboard';

export const metadata: Metadata = { title: 'Dashboard preview' };

/** A member who has finished setup and has nothing yet: every section loaded, and empty. */
const EMPTY: DashboardData = {
  onboardingComplete: true,
  pods: { kind: 'ready', data: { pods: [], requests: [] } },
  tasks: { kind: 'ready', data: [] },
  notices: { kind: 'ready', data: [] },
  learning: { kind: 'ready', active: null, finished: 0 },
};

/**
 * Internal preview of the signed-in dashboard for a member who has nothing yet. It renders the real DashboardView
 * with an empty record, so every section shows its empty state. No sample data is used.
 */
export default function DashboardPreviewPage() {
  return (
    <main id="main" className={styles.page}>
      <p>
        Internal preview: the signed-in dashboard for a member with no Pods, tasks, notices or
        learning goal yet. Every section shows its real empty state; nothing here is sample data.
      </p>
      <DashboardView data={EMPTY} />
    </main>
  );
}
