'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { authThrottle } from '@/lib/auth/throttle';
import { isTimeZone } from '@/lib/onboarding';
import {
  PROFILE_ROWS,
  isAudience,
  isRow,
  profilePayload,
  validateProfile,
  type Audience,
  type ProfileErrors,
  type ProfileForm,
  type RowId,
} from '@/lib/profile';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * Profile and privacy actions (C3 spec v1 §3). They run with the member's session; the database functions take
 * the member from auth.uid(), check every value, audit every change and are the authority. Nothing about who
 * the member is or what they may see comes from the client. Messages are fixed.
 */
export type ProfileState =
  | { status: 'idle' }
  | { status: 'saved'; changed: string[]; at: number }
  | { status: 'error'; message: string; errors?: ProfileErrors; at: number };

export type VisibilityState =
  | { status: 'idle' }
  | { status: 'saved'; row: RowId; to: Audience; at: number }
  | { status: 'all-private'; changed: number; at: number }
  | { status: 'error'; message: string; at: number };

const MESSAGES = {
  invalid: 'Some changes could not be saved. Check them and try again.',
  limited: 'Too many changes in a short time. Wait a few minutes, then try again.',
  unavailable: 'Your changes could not be saved. Nothing was lost; try again shortly.',
} as const;
const at = () => Date.now();
const key = (userId: string | undefined) => `profile:${userId ?? ''}`;

/** Sign-in and "finish onboarding first" leave the page; the rest are messages. */
function routeAway(code: string | undefined) {
  if (code === '42501') redirect('/sign-in?next=%2Fprofile');
  if (code === '55000') redirect('/onboarding');
}
const isInvalid = (code: string | undefined) => code === '22023' || code === '23514';

async function client(userId: string | undefined) {
  if (authThrottle.blocked('profilePerAccount', key(userId))) return 'limited' as const;
  authThrottle.record('profilePerAccount', key(userId));
  return (await createAuthClient()) ?? ('unavailable' as const);
}

const text = (form: FormData, k: string, max: number) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, max) : '';
};
const list = (form: FormData, k: string) =>
  form.getAll(k).filter((v): v is string => typeof v === 'string').slice(0, 20);

/** Untrusted form input to the editable profile; the database checks it again. */
function formProfile(form: FormData): ProfileForm {
  return {
    displayName: text(form, 'displayName', 200),
    headline: text(form, 'headline', 400),
    about: text(form, 'about', 2000),
    links: list(form, 'links').map((l) => l.slice(0, 600)),
    country: text(form, 'country', 10),
    city: text(form, 'city', 200),
    experience: text(form, 'experience', 40),
    intents: list(form, 'intents'),
    skills: list(form, 'skills'),
    learning: list(form, 'learning'),
    interests: list(form, 'interests'),
    hours: text(form, 'hours', 20),
    freeTimes: list(form, 'freeTimes'),
  };
}

/** Saves the whole profile form; the database audits only the fields that actually changed. */
export async function saveProfileAction(_: ProfileState, form: FormData): Promise<ProfileState> {
  const viewer = await requireViewer('/profile');
  const p = formProfile(form);
  const errors = validateProfile(p);
  if (Object.keys(errors).length) return { status: 'error', message: MESSAGES.invalid, errors, at: at() };
  const supabase = await client(viewer.userId);
  if (typeof supabase === 'string') return { status: 'error', message: MESSAGES[supabase], at: at() };
  const { data, error } = await supabase.rpc('update_profile', { p_changes: profilePayload(p) });
  if (error) {
    routeAway(error.code);
    return { status: 'error', message: isInvalid(error.code) ? MESSAGES.invalid : MESSAGES.unavailable, at: at() };
  }
  revalidatePath('/profile');
  revalidatePath('/settings/privacy');
  const changed = Array.isArray(data) ? data.filter((x): x is string => typeof x === 'string') : [];
  return { status: 'saved', changed, at: at() };
}

/** Changes who can see one row. Widening is confirmed in the interface first (R-10). */
export async function setVisibilityAction(_: VisibilityState, form: FormData): Promise<VisibilityState> {
  const viewer = await requireViewer('/settings/privacy');
  const row = form.get('row');
  const to = form.get('audience');
  if (!isRow(row) || !isAudience(to)) return { status: 'error', message: MESSAGES.invalid, at: at() };
  const supabase = await client(viewer.userId);
  if (typeof supabase === 'string') return { status: 'error', message: MESSAGES[supabase], at: at() };
  const { error } = await supabase.rpc('set_profile_visibility', { p_field: row, p_audience: to });
  if (error) {
    routeAway(error.code);
    return { status: 'error', message: isInvalid(error.code) ? MESSAGES.invalid : MESSAGES.unavailable, at: at() };
  }
  revalidatePath('/profile');
  revalidatePath('/settings/privacy');
  return { status: 'saved', row, to, at: at() };
}

/** "Make everything private": narrows every shared row (each change audited on its own; no confirmation, P-5). */
export async function makeAllPrivateAction(): Promise<VisibilityState> {
  const viewer = await requireViewer('/settings/privacy');
  const supabase = await client(viewer.userId);
  if (typeof supabase === 'string') return { status: 'error', message: MESSAGES[supabase], at: at() };
  const shared = await supabase.from('profile_visibility').select('field');
  if (shared.error) return { status: 'error', message: MESSAGES.unavailable, at: at() };
  let changed = 0;
  for (const r of shared.data ?? []) {
    if (!PROFILE_ROWS.some((x) => x.id === r.field)) continue;
    const { error } = await supabase.rpc('set_profile_visibility', { p_field: r.field, p_audience: 'only_me' });
    if (error) {
      routeAway(error.code);
      return { status: 'error', message: MESSAGES.unavailable, at: at() };
    }
    changed++;
  }
  revalidatePath('/profile');
  revalidatePath('/settings/privacy');
  return { status: 'all-private', changed, at: at() };
}

/** The member's time zone (P-11): never shown to others. */
export async function saveTimeZoneAction(_: ProfileState, form: FormData): Promise<ProfileState> {
  const viewer = await requireViewer('/settings/privacy');
  const zone = form.get('timeZone');
  if (!isTimeZone(zone)) return { status: 'error', message: MESSAGES.invalid, at: at() };
  const supabase = await client(viewer.userId);
  if (typeof supabase === 'string') return { status: 'error', message: MESSAGES[supabase], at: at() };
  const { data, error } = await supabase.rpc('update_profile', { p_changes: { time_zone: zone } });
  if (error) {
    routeAway(error.code);
    return { status: 'error', message: isInvalid(error.code) ? MESSAGES.invalid : MESSAGES.unavailable, at: at() };
  }
  revalidatePath('/settings/privacy');
  revalidatePath('/settings/security');
  const changed = Array.isArray(data) ? data.filter((x): x is string => typeof x === 'string') : [];
  return { status: 'saved', changed, at: at() };
}
