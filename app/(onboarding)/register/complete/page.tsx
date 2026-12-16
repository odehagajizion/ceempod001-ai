import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CompleteRegistration } from '@/features/account/CompleteRegistration';
import { accountKey } from '@/lib/auth/throttle';
import { openDeclarations } from '@/lib/legal/declarations';
import { parseCategory, type RegistrationDetails } from '@/lib/registration';
import { readDraft } from '@/lib/registration-data';
import { ROUTES } from '@/lib/routes';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.registerComplete.title };

/**
 * The last step of registration (R1). `?as=` only picks which form is shown; the category is stored from the submitted
 * form, once, by the database. A draft typed for another address is ignored. The name from Google is only a
 * suggestion the person can change.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ as?: string | string[] }> }) {
  const viewer = await requireViewer('/register/complete');
  if (viewer.registered) redirect(viewer.onboardingComplete ? '/home' : '/onboarding');
  const declarations = openDeclarations();
  if (!declarations) redirect('/onboarding');
  const { as } = await searchParams;
  const draft = await readDraft();
  const mine = draft?.via === 'email' && accountKey(draft.email) === accountKey(viewer.email ?? '') ? draft.details : null;
  let category = parseCategory(as);
  if (as !== 'choose') category ??= mine?.category ?? (draft?.via === 'google' ? draft.category : null);
  const initial: Partial<RegistrationDetails> = { ...mine };
  if (!mine) {
    const supabase = await createAuthClient();
    const name: unknown = (await supabase?.auth.getUser())?.data.user?.user_metadata?.full_name;
    if (typeof name === 'string') initial.fullName = name.slice(0, 120);
  }
  initial.orgEmail ||= viewer.email ?? '';
  return (
    <CompleteRegistration key={category ?? 'choose'} category={category} initial={initial} declarations={declarations} />
  );
}
