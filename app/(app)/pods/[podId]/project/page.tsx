import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProjectScreen } from '@/features/projects/ProjectScreen';
import { getProject } from '@/lib/projects';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: 'Project' };

/** A Pod's project (UI-1C). Members only once data exists; malformed ids are 404. */
export default async function Page({ params }: { params: Promise<{ podId: string }> }) {
  const { podId } = await params;
  const result = await getProject(await getViewer(), podId);
  if (result.kind === 'not-found') notFound();
  return <ProjectScreen podId={podId} result={result} />;
}
