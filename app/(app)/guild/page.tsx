import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { GuildGate, GuildQueue } from '@/features/guild/GuildScreens';
import { ROUTES } from '@/lib/routes';
import { getGuildQueue } from '@/lib/ventures-data';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.guild.title };

/** Guild application queue (H3). Role-gated: signed out, permission denied, or the queue (the database checks again). */
export default async function Page() {
  const viewer = await getViewer();
  // A Guild role holder whose session has not passed MFA steps up first (MFA spec v3, M-4).
  if (viewer.stepUpRequired) redirect('/auth/mfa?next=%2Fguild');
  const result = await getGuildQueue(viewer);
  if (result.kind === 'ready') return <GuildQueue apps={result.data} roles={viewer.roles} />;
  if (result.kind === 'not-found')
    return <GuildGate title="Guild" result={{ kind: 'not-connected' }} />;
  return <GuildGate title="Guild" result={result} />;
}
