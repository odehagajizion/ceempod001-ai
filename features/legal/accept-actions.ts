'use server';

import { redirect } from 'next/navigation';
import { safeNext } from '@/lib/auth/policy';
import {
  openDeclarations,
  readDeclarations,
  type DeclarationErrors,
} from '@/lib/legal/declarations';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

export type AcceptState =
  | { status: 'idle' }
  | { status: 'error'; message: string; errors?: DeclarationErrors; ticked?: string[] };

const UNAVAILABLE = 'Your declarations could not be recorded. Nothing changed; try again shortly.';
const STALE =
  'A policy changed while this page was open. Reload the page and read the current version.';

/** L2: an existing member records the three declarations against the versions in force, then continues. */
export async function acceptPoliciesAction(_: AcceptState, form: FormData): Promise<AcceptState> {
  await requireViewer('/legal/accept');
  const declarations = openDeclarations();
  if (!declarations) redirect('/home');
  const ticked = declarations.map((d) => d.field).filter((f) => form.get(f) === 'yes');
  const declared = readDeclarations(form, declarations);
  if (!declared.ok)
    return {
      status: 'error',
      message: declared.errors.versions ? STALE : 'Please tick each declaration to continue.',
      errors: declared.errors,
      ticked,
    };
  const supabase = await createAuthClient();
  if (!supabase) return { status: 'error', message: UNAVAILABLE, ticked };
  const { error } = await supabase.rpc(
    'record_policy_declarations' as never,
    {
      p_age_18_plus: true,
      p_terms_agreed: true,
      p_privacy_acknowledged: true,
      p_terms_version: declared.versions.terms,
      p_privacy_version: declared.versions.privacy,
      p_age_version: declared.versions.age_eligibility,
    } as never,
  );
  if (error?.code === '22023') return { status: 'error', message: STALE, ticked };
  if (error) return { status: 'error', message: UNAVAILABLE, ticked };
  const next = form.get('next');
  redirect(safeNext(typeof next === 'string' ? next : '') || '/home');
}
