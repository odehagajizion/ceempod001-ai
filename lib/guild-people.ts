// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.

/**
 * Guild people (Guild people spec v1, approved 20 Nov 2026: P-1 to P-5; R-22 G-7). Pure.
 *
 * The database is the authority: only a Guild lead at aal2 looks people up (exact email, audited, 20 an hour) or lists
 * role holders; grant_role and revoke_role keep their checks (reason 10 to 500 characters, no self-grant, Guild roles
 * only with a verified authenticator, the last lead protected). This module holds the wording and reads JSON safely.
 */

export const GRANTABLE = [
  { value: 'reviewer', label: 'Reviewer', needsMfa: false },
  { value: 'guild_safety_reviewer', label: 'Guild safety reviewer', needsMfa: true },
  { value: 'guild_reviewer', label: 'Guild reviewer', needsMfa: true },
  { value: 'guild_lead', label: 'Guild lead', needsMfa: true },
] as const;
export type GrantableRole = (typeof GRANTABLE)[number]['value'];
export const isGrantable = (v: unknown): v is GrantableRole => GRANTABLE.some((r) => r.value === v);
export const roleName = (v: string) => GRANTABLE.find((r) => r.value === v)?.label ?? v;
export const REASON_MIN = 10;
export const REASON_MAX = 500;

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** P-2: a full email address; matching is exact in the database. */
export function validateEmail(v: string): string | undefined {
  const t = v.trim();
  if (!/^[^@\s]+@[^@\s]+$/.test(t) || t.length > 320)
    return 'Enter the person’s full email address.';
  return undefined;
}
/** R-04: a reason of 10 to 500 characters for every grant and revocation. */
export function validateReason(v: string): string | undefined {
  const t = v.trim();
  if (t.length < REASON_MIN || t.length > REASON_MAX)
    return `Give a reason of ${REASON_MIN} to ${REASON_MAX} characters.`;
  if (CONTROL.test(t)) return 'Remove the special characters.';
  return undefined;
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');

export interface FoundMember {
  memberId: string;
  name: string;
  onboarded: boolean;
  mfaVerified: boolean;
  roles: string[];
  isMe: boolean;
}
export function parseFound(raw: unknown): FoundMember | null {
  const o = obj(raw);
  if (!isUuid(o.member_id)) return null;
  return {
    memberId: o.member_id,
    name: str(o.name, 60) || 'A Ceempod member',
    onboarded: o.onboarded === true,
    mfaVerified: o.mfa_verified === true,
    roles: (Array.isArray(o.roles) ? o.roles : []).filter(
      (r): r is string => typeof r === 'string',
    ),
    isMe: o.is_me === true,
  };
}

export interface RoleHolder {
  assignmentId: string;
  memberId: string;
  name: string;
  role: string;
  grantedAt: string;
  factorBound: boolean;
  isMe: boolean;
}
export const parseHolders = (raw: unknown): RoleHolder[] =>
  (Array.isArray(raw) ? raw : [])
    .map(obj)
    .flatMap((r) =>
      isUuid(r.assignment_id) && isUuid(r.member_id)
        ? [
            {
              assignmentId: r.assignment_id,
              memberId: r.member_id,
              name: str(r.name, 60) || 'A Ceempod member',
              role: str(r.role, 40),
              grantedAt: str(r.granted_at, 64),
              factorBound: r.factor_bound === true,
              isMe: r.is_me === true,
            },
          ]
        : [],
    );

/** What a lookup result allows (P-2, MFA batch): Guild roles only once an authenticator is verified. */
export function grantableFor(
  m: FoundMember,
): { value: GrantableRole; label: string; blocked: string }[] {
  return GRANTABLE.map((r) => ({
    value: r.value,
    label: r.label,
    blocked: m.isMe
      ? 'You cannot grant a role to yourself.'
      : m.roles.includes(r.value)
        ? 'Already held.'
        : r.needsMfa && !m.mfaVerified
          ? 'Needs an authenticator app first.'
          : '',
  }));
}
