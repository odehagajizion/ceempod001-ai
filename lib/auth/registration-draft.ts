/**
 * What a person typed before confirming their email, kept until they come back from the link or from Google (R1).
 *
 * It lives only in their own browser: an HttpOnly cookie, encrypted and authenticated (AES-256-GCM) with a key from
 * REGISTRATION_SECRET, for DRAFT_SECONDS. So nothing about an unconfirmed person is stored in the database or in
 * Supabase user metadata, a changed cookie is refused, and the account category cannot be set from a URL.
 *
 * It is a convenience, not an authority: the server and the database check every value again. Without
 * REGISTRATION_SECRET no draft is kept, and people fill in the form once more after confirming.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { parseCategory, type AccountCategory, type RegistrationDetails } from '../registration.ts';

export const DRAFT_COOKIE = 'ceempod-registration';
/** Longer than a confirmation link lives (otp_expiry, one hour). */
export const DRAFT_SECONDS = 2 * 60 * 60;
/** Browsers drop cookies over about 4096 bytes. */
const MAX_COOKIE = 3800;
const MIN_SECRET = 32;

/**
 * 'email': everything, bound to the address that signed up, with the declaration versions that were ticked.
 * 'google': the category only. The address is not known yet, so nothing is completed without the person.
 */
export type RegistrationDraft =
  | { via: 'email'; email: string; details: RegistrationDetails; versions: Record<string, string> }
  | { via: 'google'; category: AccountCategory };

function keyFrom(secret: string | undefined): Buffer | null {
  if (!secret || secret.length < MIN_SECRET) return null;
  return Buffer.from(hkdfSync('sha256', secret, '', 'ceempod registration draft v1', 32));
}

/** The cookie value, or null when no draft can be kept. */
export function sealDraft(
  draft: RegistrationDraft,
  secret = process.env.REGISTRATION_SECRET,
  now = Date.now(),
): string | null {
  const key = keyFrom(secret);
  if (!key) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const plain = JSON.stringify({ exp: now + DRAFT_SECONDS * 1000, draft });
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const value = Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
  return value.length <= MAX_COOKIE ? value : null;
}

/** The draft, or null when it is missing, changed, expired or not ours. */
export function openDraft(
  value: string | undefined,
  secret = process.env.REGISTRATION_SECRET,
  now = Date.now(),
): RegistrationDraft | null {
  const key = keyFrom(secret);
  if (!key || !value || value.length > MAX_COOKIE) return null;
  try {
    const raw = Buffer.from(value, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(raw.subarray(12, 28));
    const plain = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
    const { exp, draft } = JSON.parse(plain) as { exp: number; draft: RegistrationDraft };
    if (typeof exp !== 'number' || exp < now) return null;
    const category = draft.via === 'email' ? draft.details.category : draft.category;
    return parseCategory(category) ? draft : null;
  } catch {
    return null;
  }
}
