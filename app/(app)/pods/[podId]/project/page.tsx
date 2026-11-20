import { notFound, redirect } from 'next/navigation';
import { isUuid } from '@/lib/workspace';

/** Retired UI-1C project route (E2b W-10): a Pod's work now lives in its workspace's Tasks tab. */
export default async function Page({ params }: { params: Promise<{ podId: string }> }) {
  const { podId } = await params;
  if (!isUuid(podId)) notFound();
  redirect(`/pods/${podId}?tab=tasks`);
}
