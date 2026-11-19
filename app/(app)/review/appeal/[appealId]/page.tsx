import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ErrorState } from '@/components/ui/Display';
import { AppealCaseScreen } from '@/features/review/AppealParts';
import { loadAppealCase } from '@/lib/review-data';
import { requireViewer } from '@/lib/viewer';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: 'Appeal' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** /review/appeal/[id] (D4): one appeal, for its assigned decider only (anyone else gets "not found"). */
export default async function Page({ params }: { params: Promise<{ appealId: string }> }) {
  const { appealId } = await params;
  const viewer = await requireViewer(`/review/appeal/${encodeURIComponent(appealId)}`);
  if (!UUID.test(appealId)) notFound();
  const result = await loadAppealCase(appealId);
  if (result.kind === 'forbidden' || (result.kind === 'ready' && !result.data)) notFound();
  if (result.kind === 'unavailable' || !result.data)
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Appeal</h1>
        <ErrorState title="This appeal could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      </div>
    );
  return <AppealCaseScreen data={result.data} timeZone={viewer.timeZone} />;
}
