import type { Metadata } from 'next';
import { ButtonLink } from '@/components/ui/Button';
import { DiscoverPods } from '@/features/pods/Discover';
import { HowPodsForm } from '@/features/pods/PodScreens';
import styles from '@/features/pods/pods.module.css';
import { getOpenPods } from '@/lib/pods';
import { ROUTES } from '@/lib/routes';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.discover.title };

/** Discover (UI-1B, UI-1D): open Pods with filters, how Pods form, and venture applications. */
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
      <section className={styles.block} aria-labelledby="venture-title">
        <h2 id="venture-title" className={styles.blockTitle}>
          Have a venture idea?
        </h2>
        <p className={styles.lead}>
          Propose it to the Guild. If it is accepted, you can build it with a Pod and get mentoring
          and reviews.
        </p>
        <div className={styles.actions}>
          <ButtonLink href="/ventures/apply">Apply with a venture</ButtonLink>
          <ButtonLink href="/ventures/applications" variant="secondary">
            My applications
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}
