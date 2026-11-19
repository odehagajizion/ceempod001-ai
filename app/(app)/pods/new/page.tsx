import type { Metadata } from 'next';
import { CreatePodForm } from '@/features/pods/PodLive';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: ROUTES.podNew.title };

/** Start a Pod (E2a E-2). Saved to the database; the creator becomes the Founder and lands on the Pod. */
export default async function Page() {
  await requireViewer('/pods/new');
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Start a Pod</h1>
        <p className={styles.lead}>Describe what the Pod will work on. Other members see it in Discover and can ask to join.</p>
      </header>
      <CreatePodForm />
    </div>
  );
}
