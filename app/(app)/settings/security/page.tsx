import type { Metadata } from 'next';
import { StatePanel } from '@/components/patterns/StatePanel';
import { SecurityPanel, type FactorSummary } from '@/features/account/SecurityPanels';
import { isVerifiedTotp } from '@/lib/auth/mfa';
import { formatInZone } from '@/lib/onboarding';
import { ROUTES, GUILD_ROLES } from '@/lib/routes';
import { createAuthClient } from '@/lib/supabase/server';
import { currentAal, requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.security.title };

const GUILD = new Set<string>(GUILD_ROLES);

/**
 * /settings/security (MFA spec v3, M-3): the member's verified authenticator app, if any, read from the Auth
 * service on the server for this request. No factor secret is ever shown here (only during enrolment).
 */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ added?: string; removed?: string }>;
}) {
  const viewer = await requireViewer('/settings/security');
  const params = await searchParams;
  const supabase = await createAuthClient();
  const listed = supabase ? await supabase.auth.mfa.listFactors() : null;
  if (!listed || listed.error || !listed.data) {
    return (
      <StatePanel
        state={{
          kind: 'error',
          title: 'Security settings could not be loaded',
          body: 'Try again shortly.',
        }}
      />
    );
  }
  const factors: FactorSummary[] = listed.data.all.filter(isVerifiedTotp).map((f) => ({
    id: f.id,
    name: f.friendly_name || 'Authenticator app',
    // In the member's own time zone (C2, C-14); UTC when it is not set.
    addedOn: formatInZone(f.created_at, viewer.timeZone, 'date'),
  }));
  const holdsGuildRole = viewer.stepUpRequired === true || viewer.roles.some((r) => GUILD.has(r));
  return (
    <SecurityPanel
      factors={factors}
      aal={await currentAal()}
      holdsGuildRole={holdsGuildRole}
      notice={params.added === '1' ? 'added' : params.removed === '1' ? 'removed' : null}
    />
  );
}
