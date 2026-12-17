'use server';

import { redirect } from 'next/navigation';
import { authConfig, googleSignInEnabled } from '@/lib/auth/config';
import { FAILURE_MESSAGES, safeNext } from '@/lib/auth/policy';
import { authThrottle } from '@/lib/auth/throttle';
import { SIGN_UP_CLOSED, readDeclarations, type DeclarationErrors } from '@/lib/legal/declarations';
import { signUpDeclarations } from '@/lib/legal/sign-up';
import { completeRegistration, forgetDraft, keepDraft } from '@/lib/registration-data';
import {
  parseCategory,
  readRegistration,
  validateRegistration,
  type RegistrationDetails,
  type RegistrationErrors,
} from '@/lib/registration';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/** Registration actions (R1): starting Google, and the last step for anyone whose registration is not complete. */
export type GoogleState = { status: 'idle' } | { status: 'error'; message: string };

/**
 * Starts Google sign-in. Supabase Auth creates and checks the OAuth state; the PKCE verifier stays in this browser's
 * HttpOnly cookie. The category chosen on this site travels in the encrypted draft, never in the URL. Offered only
 * while sign-up is open, because Supabase creates an account for any new Google address.
 */
export async function startGoogleAction(_: GoogleState, form: FormData): Promise<GoogleState> {
  const config = authConfig();
  const supabase = await createAuthClient();
  if (!googleSignInEnabled() || !config || !supabase)
    return { status: 'error', message: FAILURE_MESSAGES['not-configured'] };
  if (!signUpDeclarations()) return { status: 'error', message: SIGN_UP_CLOSED };
  const category = parseCategory(form.get('category'));
  if (category) await keepDraft({ via: 'google', category });
  const next = category ? '/onboarding' : safeNext(form.get('next'));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${config.siteUrl}/auth/callback?via=google&next=${encodeURIComponent(next)}`,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  // Only ever to this project's own auth service.
  if (error || !data.url || new URL(data.url).origin !== config.url)
    return { status: 'error', message: FAILURE_MESSAGES.unavailable };
  redirect(data.url);
}

export type CompleteState =
  | { status: 'idle' }
  | {
      status: 'error';
      message?: string;
      fields?: RegistrationErrors & DeclarationErrors;
      values: RegistrationDetails;
      ticked: string[];
    };

const MESSAGES = {
  stale: 'A policy changed while this page was open. Reload the page and read the current version.',
  invalid: 'Some details could not be saved. Check them and try again.',
  unconfirmed: 'Confirm your email address first, using the link we sent you.',
  closed: 'Your account cannot be completed just now.',
  unavailable: 'Your details could not be saved. Try again shortly.',
} as const;

/** The last step: category, details and the declarations, for the signed-in person only. Once. */
export async function completeRegistrationAction(_: CompleteState, form: FormData): Promise<CompleteState> {
  const viewer = await requireViewer('/register/complete');
  const category = parseCategory(form.get('category')) ?? 'individual';
  const values = readRegistration(form, category);
  const declarations = signUpDeclarations();
  const ticked = (declarations ?? []).map((d) => d.field).filter((f) => form.get(f) === 'yes');
  if (!declarations) return { status: 'error', message: SIGN_UP_CLOSED, values, ticked };
  const declared = readDeclarations(form, declarations);
  const fields = { ...validateRegistration(values), ...(declared.ok ? {} : declared.errors) };
  if (!declared.ok || Object.keys(fields).length) return { status: 'error', fields, values, ticked };
  const key = `registration:${viewer.userId ?? ''}`;
  if (authThrottle.blocked('onboardingPerAccount', key))
    return { status: 'error', message: FAILURE_MESSAGES['rate-limited'], values, ticked };
  authThrottle.record('onboardingPerAccount', key);
  const supabase = await createAuthClient();
  if (!supabase) return { status: 'error', message: MESSAGES.unavailable, values, ticked };
  const result = await completeRegistration(supabase, values, declared.versions);
  if (!result.ok) return { status: 'error', message: MESSAGES[result.reason], values, ticked };
  await forgetDraft();
  redirect(result.to);
}
