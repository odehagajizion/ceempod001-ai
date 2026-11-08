import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PodScreen } from '@/features/pods/PodScreens';
import { getPod } from '@/lib/pods';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: 'Pod workspace' };

/** One Pod's workspace (UI-1B). Members only once data exists; malformed ids are 404. */
export default async function Page({ params }: { params: Promise<{ podId: string }> }) {
  const { podId } = await params;
  const result = await getPod(await getViewer(), podId);
  if (result.kind === 'not-found') notFound();
  return <PodScreen result={result} />;
}
