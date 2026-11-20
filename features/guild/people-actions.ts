'use server';

import { revalidatePath } from 'next/cache';
import {
  isGrantable,
  isUuid,
  parseFound,
  validateEmail,
  validateReason,
  type FoundMember,
} from '@/lib/guild-people';
import { createAuthClient } from '@/lib/supabase/server';
import { requireViewer } from '@/lib/viewer';

/**
 * Guild people actions (P-1 to P-4). The database checks everything again: a Guild lead at aal2, exact email,
 * 20 lookups an hour, reason, no self-grant, a verified authenticator for Guild roles, the last lead protected.
 * The email is never logged or stored by these actions. Messages are fixed.
 */
export type PeopleState =
  | { status: 'idle' }
  | { status: 'found'; member: FoundMember; at: number }
  | { status: 'done'; message: string; at: number }
  | { status: 'error'; message: string; at: number };

const at = () => Date.now();
const fail = (message: string): PeopleState => ({ status: 'error', message, at: at() });
const M = {
  forbidden:
    'Only a Guild lead, signed in with their authenticator app, can do this. Reload the page.',
  unavailable: 'That could not be done. Nothing changed; try again shortly.',
} as const;
const text = (form: FormData, k: string) => {
  const v = form.get(k);
  return typeof v === 'string' ? v.slice(0, 1000) : '';
};

export async function findMemberAction(_: PeopleState, form: FormData): Promise<PeopleState> {
  const email = text(form, 'email');
  const problem = validateEmail(email);
  if (problem) return fail(problem);
  await requireViewer('/guild/people');
  const supabase = await createAuthClient();
  if (!supabase) return fail(M.unavailable);
  const { data, error } = await supabase.rpc(
    'find_member_for_grant' as never,
    { p_email: email.trim() } as never,
  );
  if (error) {
    if (error.code === 'P0002')
      return fail('No account uses that email address. Check it, or ask them to sign up first.');
    if (error.code === '54000')
      return fail('You have looked up 20 people in the last hour. Try again later.');
    if (error.code === '42501') return fail(M.forbidden);
    if (error.code === '22023') return fail('Enter the person’s full email address.');
    return fail(M.unavailable);
  }
  const member = parseFound(data);
  return member ? { status: 'found', member, at: at() } : fail(M.unavailable);
}

export async function grantRoleAction(_: PeopleState, form: FormData): Promise<PeopleState> {
  const member = form.get('member');
  const role = form.get('role');
  const reason = text(form, 'reason');
  if (!isUuid(member) || !isGrantable(role)) return fail('Choose a role.');
  const problem = validateReason(reason);
  if (problem) return fail(problem);
  await requireViewer('/guild/people');
  const supabase = await createAuthClient();
  if (!supabase) return fail(M.unavailable);
  const { error } = await supabase.rpc(
    'grant_role' as never,
    { p_member: member, p_role: role, p_reason: reason.trim() } as never,
  );
  if (error) {
    if (error.code === '23505') return fail('They already hold this role.');
    if (error.code === '42501')
      return fail(
        error.message?.includes('MFA') && !error.message.includes('signed in')
          ? 'They need to enrol an authenticator app first.'
          : error.message?.includes('themselves')
            ? 'You cannot grant a role to yourself.'
            : M.forbidden,
      );
    if (error.code === '22023')
      return fail('That could not be granted. Check the role and the reason.');
    return fail(M.unavailable);
  }
  revalidatePath('/guild/people');
  return {
    status: 'done',
    message: 'Role granted. It is recorded with your reason and appears in their access log.',
    at: at(),
  };
}

export async function revokeRoleAction(_: PeopleState, form: FormData): Promise<PeopleState> {
  const assignment = form.get('assignment');
  const reason = text(form, 'reason');
  if (!isUuid(assignment)) return fail(M.unavailable);
  const problem = validateReason(reason);
  if (problem) return fail(problem);
  await requireViewer('/guild/people');
  const supabase = await createAuthClient();
  if (!supabase) return fail(M.unavailable);
  const { error } = await supabase.rpc(
    'revoke_role' as never,
    { p_assignment: assignment, p_reason: reason.trim() } as never,
  );
  if (error) {
    if (error.code === '42501')
      return fail(
        error.message?.includes('last')
          ? 'The last Guild lead cannot be revoked. Grant another lead first.'
          : error.message?.includes('their own')
            ? 'You cannot revoke your own role. Another Guild lead can.'
            : M.forbidden,
      );
    return fail(M.unavailable);
  }
  revalidatePath('/guild/people');
  return { status: 'done', message: 'Role revoked. It is recorded with your reason.', at: at() };
}
