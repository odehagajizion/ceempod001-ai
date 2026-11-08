import type { Metadata } from 'next';
import { DashboardView } from '@/features/dashboard/Dashboard';
import styles from '@/features/design-system/design.module.css';
import { emptyDashboard } from '@/lib/dashboard';

export const metadata: Metadata = { title: 'Dashboard preview' };

/**
 * Internal preview of the signed-in dashboard (UI-1A) for a member who has nothing yet. It renders the real
 * DashboardView with an empty record, so every section shows its empty state. No sample data is used.
 */
export default function DashboardPreviewPage() {
  return (
    <main id="main" className={styles.page}>
      <p>
        Internal preview: the signed-in dashboard for a member with no profile, Pods or projects
        yet. Every section shows its real empty state; nothing here is sample data.
      </p>
      <DashboardView data={emptyDashboard('new member')} />
    </main>
  );
}
