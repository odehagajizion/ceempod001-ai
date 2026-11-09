import type { Metadata } from 'next';
import { GuildGate, GuildQueue } from '@/features/guild/GuildScreens';
import { ROUTES } from '@/lib/routes';
import { getGuildQueue } from '@/lib/ventures';
import { getViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.guild.title };

/** Guild application queue (UI-1D). Role-gated: signed out, permission denied, or the queue. */
export default async function Page() {
  const viewer = await getViewer();
  const result = await getGuildQueue(viewer);
  if (result.kind === 'ready') return <GuildQueue apps={result.data} roles={viewer.roles} />;
  if (result.kind === 'not-found')
    return <GuildGate title="Guild" result={{ kind: 'not-connected' }} />;
  return <GuildGate title="Guild" result={result} />;
}
