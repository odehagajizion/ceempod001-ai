import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ErrorState } from '@/components/ui/Display';
import { ReviewCaseScreen } from '@/features/review/ReviewCase';
import { loadCase } from '@/lib/review-data';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: 'Review' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** /review/[id] (D2): one case, for its assigned reviewer only (anyone else gets "not found"). */
export default async function Page({ params }: { params: Promise<{ assignmentId: string }> }) {
  const { assignmentId } = await params;
  const viewer = await requireViewer(`/review/${encodeURIComponent(assignmentId)}`);
  if (!UUID.test(assignmentId)) notFound();
  const result = await loadCase(assignmentId);
  if (result.kind === 'forbidden' || (result.kind === 'ready' && !result.data)) notFound();
  if (result.kind === 'unavailable' || !result.data)
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Review</h1>
        <ErrorState title="This review could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      </div>
    );
  return <ReviewCaseScreen data={result.data} timeZone={viewer.timeZone} />;
}
