import type { Metadata } from 'next';
import { DiscoverPods } from '@/features/pods/Discover';
import { HowPodsForm } from '@/features/pods/PodScreens';
import styles from '@/features/pods/pods.module.css';
import { getOpenPods } from '@/lib/pods';
import { ROUTES } from '@/lib/routes';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.discover.title };

/** Discover (UI-1B): open Pods with filters, and how Pods form. Listings are not connected yet. */
export default async function Page() {
  const result = await getOpenPods(await getViewer());
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Discover</h1>
        <p className={styles.lead}>
          Find a Pod to join: a small team working toward the same kind of goal as you.
        </p>
      </header>
      <DiscoverPods result={result} />
      <HowPodsForm />
    </div>
  );
}
