import 'server-only';
import { cookies } from 'next/headers';
import { authConfig } from '@/lib/auth/config';
import { logAuthEvent } from '@/lib/auth/events';
import {
  DRAFT_COOKIE,
  DRAFT_SECONDS,
  openDraft,
  sealDraft,
  type RegistrationDraft,
} from '@/lib/auth/registration-draft';
import { accountKey } from '@/lib/auth/throttle';
import { openDeclarations } from '@/lib/legal/declarations';
import {
  afterRegistration,
  organisationPayload,
  parseCategory,
  type RegistrationDetails,
} from '@/lib/registration';
import { createAuthClient } from '@/lib/supabase/server';

type AuthClient = NonNullable<Awaited<ReturnType<typeof createAuthClient>>>;

/** Keeps what was typed until the person comes back. Without a secret, or when it is too long, nothing is kept. */
export async function keepDraft(draft: RegistrationDraft): Promise<void> {
  const store = await cookies();
  const value = sealDraft(draft);
  if (!value) {
    store.delete(DRAFT_COOKIE);
    return;
  }
  store.set(DRAFT_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: authConfig()?.siteUrl.startsWith('https://') ?? true,
    path: '/',
    maxAge: DRAFT_SECONDS,
  });
}

export const readDraft = async () => openDraft((await cookies()).get(DRAFT_COOKIE)?.value);
export const forgetDraft = async () => {
  (await cookies()).delete(DRAFT_COOKIE);
};

export type CompleteResult =
  | { ok: true; to: string }
  | { ok: false; reason: 'stale' | 'invalid' | 'unconfirmed' | 'closed' | 'unavailable' };

/** Asks the database to complete the signed-in person's registration. The database is the authority. */
export async function completeRegistration(
  supabase: AuthClient,
  details: RegistrationDetails,
  versions: Record<string, string>,
): Promise<CompleteResult> {
  const { data, error } = await supabase.rpc('complete_registration', {
    p_category: details.category,
    p_full_name: details.fullName,
    p_age_18_plus: true,
    p_terms_agreed: true,
    p_privacy_acknowledged: true,
    p_terms_version: versions.terms ?? '',
    p_privacy_version: versions.privacy ?? '',
    p_age_version: versions.age_eligibility ?? '',
    p_organisation: organisationPayload(details) ?? undefined,
  });
  if (!error) {
    const category = parseCategory(data);
    return category ? { ok: true, to: afterRegistration(category) } : { ok: false, reason: 'unavailable' };
  }
  logAuthEvent('registration-refused');
  if (error.code === '22023')
    return { ok: false, reason: error.message?.includes('policy changed') ? 'stale' : 'invalid' };
  if (error.code === '23514' || error.code === '23502') return { ok: false, reason: 'invalid' };
  if (error.code === '42501') return { ok: false, reason: 'unconfirmed' };
  if (error.code === '55000') return { ok: false, reason: 'closed' };
  return { ok: false, reason: 'unavailable' };
}

/**
 * Where to send someone who has just come back from a confirmation link or from Google, signed in.
 *   - already registered (or sign-up is closed, or their record cannot be read): `next`, as before R1;
 *   - signed up with email in this browser: their registration is completed from the draft, only if the draft is for
 *     this very address;
 *   - anyone else, including every new Google account: the last step, where they choose and confirm themselves.
 * The database refuses member actions without the declarations whatever this decides.
 */
export async function continueRegistration(
  supabase: AuthClient,
  user: { id: string; email?: string },
  next: string,
): Promise<string> {
  const { data, error } = await supabase
    .from('members')
    .select('account_category, onboarding_completed_at')
    .eq('id', user.id)
    .maybeSingle();
  if (error || !data || !openDeclarations()) return next;
  if (data.account_category || data.onboarding_completed_at) {
    await forgetDraft();
    return next;
  }
  const draft = await readDraft();
  if (draft?.via === 'email' && accountKey(draft.email) === accountKey(user.email ?? '')) {
    const result = await completeRegistration(supabase, draft.details, draft.versions);
    if (result.ok) {
      await forgetDraft();
      return result.to;
    }
  }
  return '/register/complete';
}

export interface OrganisationRegistration {
  name: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  submittedAt: string;
}

/** The signed-in person's own newest organisation registration (RLS: own rows). undefined: could not be read. */
export async function readMyOrganisationRegistration(
  userId: string,
): Promise<OrganisationRegistration | null | undefined> {
  const supabase = await createAuthClient();
  if (!supabase) return undefined;
  const { data, error } = await supabase
    .from('organisation_registrations')
    .select('name, status, submitted_at')
    .eq('member_id', userId)
    .order('submitted_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return undefined;
  if (!data) return null;
  return {
    name: data.name,
    status: data.status as OrganisationRegistration['status'],
    submittedAt: data.submitted_at,
  };
}
