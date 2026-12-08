import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { GuildApplicationReview, GuildGate } from '@/features/guild/GuildScreens';
import { getGuildApplication } from '@/lib/ventures-data';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: 'Guild review' };

/** One application under Guild review (UI-1D). Role-gated; malformed ids are 404. */
export default async function Page({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  const viewer = await getViewer();
  // A Guild role holder whose session has not passed MFA steps up first (MFA spec v3, M-4).
  if (viewer.stepUpRequired)
    redirect(`/auth/mfa?next=${encodeURIComponent(`/guild/applications/${applicationId}`)}`);
  const result = await getGuildApplication(viewer, applicationId);
  if (result.kind === 'not-found') notFound();
  if (result.kind === 'ready')
    return <GuildApplicationReview app={result.data} roles={viewer.roles} />;
  return <GuildGate title="Guild review" result={result} />;
}
