// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.
import { INTEREST_OPTIONS, PARTICIPATION_OPTIONS, type Option } from './legacy-setup.ts';

/**
 * Profile and privacy (UI-1E). Pure.
 *
 * Approved rule: every profile field is private until the member chooses to share it, and each visibility
 * change is confirmed (readiness plan §C3). The audiences themselves are not decided (GAP-21); the three
 * used here are the plan's own example and are marked provisional on screen. Enforcement belongs in the
 * database (RLS and a visibility view), not in the interface.
 */

export const AUDIENCES = [
  { value: 'private', label: 'Only me', hint: 'Nobody else can see this.' },
  { value: 'pods', label: 'My Pod members', hint: 'People in Pods you belong to.' },
  { value: 'members', label: 'Signed-in members', hint: 'Anyone with a Ceempod account.' },
] as const;
export type Audience = (typeof AUDIENCES)[number]['value'];
const AUDIENCE_SET = new Set<string>(AUDIENCES.map((a) => a.value));
export const audienceLabel = (a: Audience) => AUDIENCES.find((x) => x.value === a)?.label ?? a;

export const PROFILE_FIELDS = [
  { id: 'displayName', label: 'Name' },
  { id: 'headline', label: 'Headline' },
  { id: 'bio', label: 'About' },
  { id: 'areas', label: 'Areas' },
  { id: 'participation', label: 'How you take part' },
  { id: 'links', label: 'Links' },
] as const;
export type ProfileFieldId = (typeof PROFILE_FIELDS)[number]['id'];

export interface Profile {
  displayName: string;
  headline: string;
  bio: string;
  areas: string[];
  participation: string;
  links: string[];
  visibility: Record<ProfileFieldId, Audience>;
}

export const PRIVATE_VISIBILITY: Record<ProfileFieldId, Audience> = {
  displayName: 'private',
  headline: 'private',
  bio: 'private',
  areas: 'private',
  participation: 'private',
  links: 'private',
};

export const EMPTY_PROFILE: Profile = {
  displayName: '',
  headline: '',
  bio: '',
  areas: [],
  participation: '',
  links: [''],
  visibility: PRIVATE_VISIBILITY,
};

export const PROFILE_LIMITS = {
  name: [1, 50],
  headline: 100,
  bio: 600,
  areas: 5,
  links: 3,
  link: 500,
} as const;

const AREAS = new Set(INTEREST_OPTIONS.map((o) => o.value));
const PARTICIPATION = new Set(PARTICIPATION_OPTIONS.map((o) => o.value));
export {
  INTEREST_OPTIONS as PROFILE_AREA_OPTIONS,
  PARTICIPATION_OPTIONS as PROFILE_PARTICIPATION_OPTIONS,
};
export type { Option };

export function validLink(raw: string): boolean {
  const s = raw.trim();
  if (s === '' || s.length > PROFILE_LIMITS.link || /\s/.test(s)) return false;
  try {
    const u = new URL(s);
    return (
      u.protocol === 'https:' && u.hostname.includes('.') && u.username === '' && u.password === ''
    );
  } catch {
    return false;
  }
}

export type ProfileErrors = Partial<Record<ProfileFieldId, string>>;

export function validateProfile(p: Profile): ProfileErrors {
  const e: ProfileErrors = {};
  const name = p.displayName.trim();
  if (name.length < PROFILE_LIMITS.name[0]) e.displayName = 'Enter the name other members see.';
  else if (name.length > PROFILE_LIMITS.name[1])
    e.displayName = `Use ${PROFILE_LIMITS.name[1]} characters or fewer.`;
  if (p.headline.trim().length > PROFILE_LIMITS.headline)
    e.headline = `Use ${PROFILE_LIMITS.headline} characters or fewer.`;
  if (p.bio.trim().length > PROFILE_LIMITS.bio)
    e.bio = `Use ${PROFILE_LIMITS.bio} characters or fewer.`;
  if (p.areas.length > PROFILE_LIMITS.areas || p.areas.some((a) => !AREAS.has(a)))
    e.areas = `Choose up to ${PROFILE_LIMITS.areas} areas.`;
  if (p.participation !== '' && !PARTICIPATION.has(p.participation))
    e.participation = 'Choose one of the options.';
  const links = p.links.map((l) => l.trim()).filter(Boolean);
  if (links.length > PROFILE_LIMITS.links) e.links = `Add up to ${PROFILE_LIMITS.links} links.`;
  else if (links.some((l) => !validLink(l))) e.links = 'Links must be full https:// addresses.';
  return e;
}

export function setVisibility(p: Profile, field: ProfileFieldId, audience: Audience): Profile {
  if (!AUDIENCE_SET.has(audience)) return p;
  return { ...p, visibility: { ...p.visibility, [field]: audience } };
}

export type Viewpoint = 'pods' | 'members';

/**
 * Which fields someone else would see. 'pods' (a Pod member) sees fields shared with Pod members or with all
 * signed-in members; 'members' (anyone signed in) sees only fields shared with all signed-in members.
 * Empty fields are left out: there is nothing to show.
 */
export function visibleTo(p: Profile, viewer: Viewpoint): ProfileFieldId[] {
  const allowed: readonly Audience[] = viewer === 'pods' ? ['pods', 'members'] : ['members'];
  return PROFILE_FIELDS.map((f) => f.id).filter(
    (id) => allowed.includes(p.visibility[id]) && !isEmpty(p, id),
  );
}

export function isEmpty(p: Profile, id: ProfileFieldId): boolean {
  const v = p[id];
  return Array.isArray(v) ? v.filter((x) => x.trim() !== '').length === 0 : v.trim() === '';
}

/** Parses a stored profile. Untrusted: unknown audiences fall back to private, values are limited. */
export function parseProfile(raw: unknown): Profile | null {
  let v: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 20_000) return null;
    try {
      v = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
  const vis = (o.visibility && typeof o.visibility === 'object' ? o.visibility : {}) as Record<
    string,
    unknown
  >;
  const visibility = { ...PRIVATE_VISIBILITY };
  for (const f of PROFILE_FIELDS) {
    const a = vis[f.id];
    if (typeof a === 'string' && AUDIENCE_SET.has(a)) visibility[f.id] = a as Audience;
  }
  const links = Array.isArray(o.links)
    ? o.links.map((l) => str(l, PROFILE_LIMITS.link)).slice(0, PROFILE_LIMITS.links)
    : [''];
  return {
    displayName: str(o.displayName, PROFILE_LIMITS.name[1]),
    headline: str(o.headline, PROFILE_LIMITS.headline),
    bio: str(o.bio, PROFILE_LIMITS.bio),
    areas: Array.isArray(o.areas)
      ? [
          ...new Set(o.areas.filter((a): a is string => typeof a === 'string' && AREAS.has(a))),
        ].slice(0, PROFILE_LIMITS.areas)
      : [],
    participation:
      typeof o.participation === 'string' && PARTICIPATION.has(o.participation)
        ? o.participation
        : '',
    links: links.length ? links : [''],
    visibility,
  };
}
