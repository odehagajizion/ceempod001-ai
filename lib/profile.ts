// Explicit .ts extensions: the unit tests run this module directly with Node's type stripping.
import {
  COUNTRY_CODES,
  EXPERIENCE_OPTIONS,
  FREE_TIME_OPTIONS,
  HOURS_OPTIONS,
  INTENT_OPTIONS,
  INTEREST_OPTIONS,
  LEARNING_OPTIONS,
  SKILL_OPTIONS,
  isTimeZone,
  type Option,
} from './onboarding.ts';
import { describeSkills, parseMemberSkills, type MemberSkill } from './skills.ts';

/**
 * Profile and privacy (batch C3; C3 spec v1, approved 19 Nov 2026: P-1 to P-16; R-08 to R-11). Pure.
 *
 * The database is the authority (migration 20261123120000): it stores who can see each row, returns only the
 * rows a viewer may see (get_member_profile), checks every value and audits every change. This module shapes
 * the screens: the rows and audiences, which changes widen (R-10: only those ask first), the "Saved" wording
 * (SC-09), link and length checks before sending, and reading the database's JSON defensively.
 */

/** R-08: three audiences; Only me is the default for every row (no stored setting). */
export const AUDIENCES = [
  { value: 'only_me', label: 'Only me', hint: 'Nobody else can see this.' },
  {
    value: 'my_pods',
    label: 'My Pods',
    hint: 'Current members of Pods you belong to. When you leave a Pod, its members no longer can.',
  },
  { value: 'all_members', label: 'All members', hint: 'Anyone with a Ceempod account, and the Guild.' },
] as const;
export type Audience = (typeof AUDIENCES)[number]['value'];
const AUDIENCE_RANK: Record<Audience, number> = { only_me: 0, my_pods: 1, all_members: 2 };
export const isAudience = (v: unknown): v is Audience =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(AUDIENCE_RANK, v);
export const audienceLabel = (a: Audience) => AUDIENCES.find((x) => x.value === a)?.label ?? a;

/** P-1: the eight rows, in the order of private.profile_fields(). */
export const PROFILE_ROWS = [
  { id: 'name', label: 'Name' },
  { id: 'headline', label: 'Headline' },
  { id: 'about', label: 'About' },
  { id: 'links', label: 'Links' },
  { id: 'location', label: 'City and country' },
  { id: 'participation', label: 'Experience and how you take part' },
  { id: 'skills', label: 'Skills, learning and interests' },
  { id: 'availability', label: 'Availability' },
  // D3 (S-7): from reviews only, default Only me like every row.
  { id: 'levels', label: 'Skill levels' },
  { id: 'reviewed_evidence', label: 'Reviewed evidence' },
] as const;
export type RowId = (typeof PROFILE_ROWS)[number]['id'];
const ROW_IDS = new Set<string>(PROFILE_ROWS.map((r) => r.id));
export const isRow = (v: unknown): v is RowId => typeof v === 'string' && ROW_IDS.has(v);
export const rowLabel = (id: RowId) => PROFILE_ROWS.find((r) => r.id === id)?.label ?? id;

/** R-10: only a change that lets more people see a row asks for confirmation first. */
export const widens = (from: Audience, to: Audience) => AUDIENCE_RANK[to] > AUDIENCE_RANK[from];

/** SC-09's confirmation after a change. */
export const savedMessage = (row: RowId, to: Audience) =>
  `Saved. ${rowLabel(row)} is now visible to: ${audienceLabel(to)}. This change is in your history. You can change it back any time.`;

/** The question asked before widening (R-10), saying exactly who will be able to see the row. */
export function widenQuestion(row: RowId, to: Audience): { title: string; body: string; confirm: string } {
  const what = rowLabel(row).toLowerCase();
  return to === 'all_members'
    ? {
        title: `Share your ${what} with all members?`,
        body: `Anyone with a Ceempod account will be able to see your ${what}, and so will the Guild. Guild views appear in your access log. You can make it private again at any time.`,
        confirm: 'Share with all members',
      }
    : {
        title: `Share your ${what} with your Pods?`,
        body: `Current members of Pods you belong to will be able to see your ${what}. When you leave a Pod, its members no longer can. You can make it private again at any time.`,
        confirm: 'Share with my Pods',
      };
}

/* ------------------------------------------------------------------------------------------- values */

export const PROFILE_LIMITS = { name: 50, headline: 140, about: 600, links: 3, link: 500, city: 60 } as const;

/** P-15: a full https address with a host, no spaces or credentials. The database checks the same shape. */
export function validLink(raw: string): boolean {
  const s = raw.trim();
  if (s === '' || s.length > PROFILE_LIMITS.link || /\s/.test(s) || CONTROL_LINE.test(s)) return false;
  if (!/^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]{1,5})?(\/\S*)?$/.test(s)) return false;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' && u.username === '' && u.password === '';
  } catch {
    return false;
  }
}

export interface ProfileForm {
  displayName: string;
  headline: string;
  about: string;
  links: string[];
  country: string;
  city: string;
  experience: string;
  intents: string[];
  skills: string[];
  learning: string[];
  interests: string[];
  hours: string;
  freeTimes: string[];
}
export type ProfileErrors = Partial<Record<keyof ProfileForm, string>>;

const set = (o: readonly Option[]) => new Set(o.map((x) => x.value));
const LISTS = {
  intents: set(INTENT_OPTIONS),
  experience: set(EXPERIENCE_OPTIONS),
  skills: set(SKILL_OPTIONS),
  learning: set(LEARNING_OPTIONS),
  interests: set(INTEREST_OPTIONS),
  hours: set(HOURS_OPTIONS),
  freeTimes: set(FREE_TIME_OPTIONS),
  countries: new Set(COUNTRY_CODES),
};
const CONTROL_LINE = /[\u0000-\u001f\u007f]/;
const CONTROL_TEXT = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

function lengthError(v: string, max: number, pattern: RegExp): string | undefined {
  const t = v.trim();
  if (t.length > max) return `Use ${max} characters or fewer.`;
  if (pattern.test(t)) return 'Remove the special characters.';
  return undefined;
}

export function validateProfile(p: ProfileForm): ProfileErrors {
  const e: ProfileErrors = {};
  const name = p.displayName.trim();
  if (!name) e.displayName = 'Enter the name other members see.';
  else e.displayName = lengthError(name, PROFILE_LIMITS.name, CONTROL_LINE);
  e.headline = lengthError(p.headline, PROFILE_LIMITS.headline, CONTROL_LINE);
  e.about = lengthError(p.about, PROFILE_LIMITS.about, CONTROL_TEXT);
  e.city = lengthError(p.city, PROFILE_LIMITS.city, CONTROL_LINE);
  const links = p.links.map((l) => l.trim()).filter(Boolean);
  if (links.length > PROFILE_LIMITS.links) e.links = `Add up to ${PROFILE_LIMITS.links} links.`;
  else if (links.some((l) => !validLink(l))) e.links = 'Links must be full https:// addresses.';
  else if (new Set(links).size !== links.length) e.links = 'Each link can be added once.';
  if (p.country && !LISTS.countries.has(p.country)) e.country = 'Choose a country from the list.';
  if (p.experience && !LISTS.experience.has(p.experience)) e.experience = 'Choose from the options shown.';
  if (p.hours && !LISTS.hours.has(p.hours)) e.hours = 'Choose from the options shown.';
  for (const k of ['intents', 'skills', 'learning', 'interests', 'freeTimes'] as const)
    if (!p[k].every((v) => LISTS[k].has(v))) e[k] = 'Choose from the options shown.';
  for (const k of Object.keys(e) as (keyof ProfileForm)[]) if (e[k] === undefined) delete e[k];
  return e;
}

const orNull = (s: string) => (s.trim() === '' ? null : s.trim());

/** The JSON update_profile(p_changes) expects: every editable profile key, empty text as null. */
export function profilePayload(p: ProfileForm): Record<string, string | string[] | null> {
  return {
    display_name: p.displayName.trim(),
    headline: orNull(p.headline),
    summary: orNull(p.about),
    links: [...new Set(p.links.map((l) => l.trim()).filter(Boolean))],
    country: orNull(p.country),
    city: orNull(p.city),
    experience: orNull(p.experience),
    intents: p.intents,
    skills: p.skills,
    learning: p.learning,
    interests: p.interests,
    hours: orNull(p.hours),
    free_times: p.freeTimes,
  };
}

/** Plain-language names for the fields update_profile reports as changed. */
export const CHANGED_FIELD_LABELS: Record<string, string> = {
  display_name: 'name',
  headline: 'headline',
  summary: 'about',
  links: 'links',
  country: 'country',
  city: 'city',
  experience: 'experience',
  intents: 'how you take part',
  skills: 'skills',
  learning: 'what you want to learn',
  interests: 'interests',
  hours: 'hours',
  free_times: 'free times',
  time_zone: 'time zone',
};

/* ----------------------------------------------------------------- reading get_member_profile() */

const str = (v: unknown, max = 600) => (typeof v === 'string' ? v.slice(0, max) : '');
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const pick = (v: unknown, allowed: Set<string>) => (typeof v === 'string' && allowed.has(v) ? v : '');
const many = (v: unknown, allowed: Set<string>) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && allowed.has(x)))] : [];

/** What one viewer sees: only the rows the database returned (P-8). */
/** D3 (R-14): a skill's reviewed level. */
export interface LevelRow {
  skill: string;
  level: 'exploring' | 'practising' | 'demonstrated';
}
export interface ReviewedItem {
  title: string;
  skill: string;
  links: string[];
}
export const LEVEL_LABELS = { exploring: 'Exploring', practising: 'Practising', demonstrated: 'Demonstrated' } as const;

export interface ProfileView {
  displayLabel: string;
  visible: RowId[];
  values: ProfileForm;
  /** D3: present only when the row is visible to this viewer. */
  levels: LevelRow[];
  /** C2.1: the member's own SELF-ASSESSED skills, under the Skills row's visibility. Never a reviewed level. */
  selfAssessed: MemberSkill[];
  reviewedEvidence: ReviewedItem[];
}

export interface VisibilityChange {
  at: string;
  row: RowId;
  from: Audience;
  to: Audience;
}

/** The member's own profile: every row, plus their settings. */
export interface OwnProfile extends ProfileView {
  visibility: Record<RowId, Audience>;
  timeZone: string;
  recentChanges: VisibilityChange[];
}

/** get_member_profile() JSON to a view. Untrusted shape: unknown rows, values and audiences are dropped. */
export function parseProfileView(raw: unknown): ProfileView {
  const o = obj(raw);
  const visible = Array.isArray(o.visible) ? o.visible.filter(isRow) : [];
  const location = obj(o.location);
  const participation = obj(o.participation);
  const skills = obj(o.skills);
  const availability = obj(o.availability);
  const levels = (Array.isArray(o.levels) ? o.levels : []).map(obj).flatMap((l) =>
    LISTS.skills.has(str(l.skill, 40)) && Object.prototype.hasOwnProperty.call(LEVEL_LABELS, str(l.level, 20))
      ? [{ skill: str(l.skill, 40), level: str(l.level, 20) as LevelRow['level'] }]
      : [],
  );
  const reviewedEvidence = (Array.isArray(o.reviewed_evidence) ? o.reviewed_evidence : []).map(obj).flatMap((r) =>
    str(r.title, 100)
      ? [{
          title: str(r.title, 100),
          skill: pick(r.skill, LISTS.skills),
          links: Array.isArray(r.links) ? r.links.filter((l): l is string => typeof l === 'string' && validLink(l)).slice(0, 3) : [],
        }]
      : [],
  );
  return {
    levels,
    selfAssessed: parseMemberSkills(skills.self_assessed),
    reviewedEvidence,
    displayLabel: str(o.display_label, PROFILE_LIMITS.name) || 'A Ceempod member',
    visible,
    values: {
      displayName: str(o.name, PROFILE_LIMITS.name),
      headline: str(o.headline, PROFILE_LIMITS.headline),
      about: str(o.about, PROFILE_LIMITS.about),
      links: Array.isArray(o.links)
        ? o.links.filter((l): l is string => typeof l === 'string' && validLink(l)).slice(0, PROFILE_LIMITS.links)
        : [],
      country: pick(location.country, LISTS.countries),
      city: str(location.city, PROFILE_LIMITS.city),
      experience: pick(participation.experience, LISTS.experience),
      intents: many(participation.intents, LISTS.intents),
      skills: many(skills.skills, LISTS.skills),
      learning: many(skills.learning, LISTS.learning),
      interests: many(skills.interests, LISTS.interests),
      hours: pick(availability.hours, LISTS.hours),
      freeTimes: many(availability.free_times, LISTS.freeTimes),
    },
  };
}

export function parseOwnProfile(raw: unknown): OwnProfile {
  const o = obj(raw);
  const view = parseProfileView(raw);
  const vis = obj(o.visibility);
  const visibility = Object.fromEntries(
    PROFILE_ROWS.map((r) => [r.id, isAudience(vis[r.id]) ? vis[r.id] : 'only_me']),
  ) as Record<RowId, Audience>;
  const recentChanges = (Array.isArray(o.recent_changes) ? o.recent_changes : [])
    .map(obj)
    .filter((c) => isRow(c.field) && isAudience(c.from) && isAudience(c.to) && typeof c.at === 'string')
    .map((c) => ({ at: c.at as string, row: c.field as RowId, from: c.from as Audience, to: c.to as Audience }))
    .slice(0, 5);
  return {
    ...view,
    visibility,
    timeZone: isTimeZone(o.time_zone) ? o.time_zone : '',
    recentChanges,
  };
}

/** The plain-language value of one row, for the profile and the preview. Empty rows give ''. */
export function rowValue(
  row: RowId,
  view: Pick<ProfileView, 'values' | 'levels' | 'reviewedEvidence'> & Partial<Pick<ProfileView, 'selfAssessed'>>,
  labels: (list: readonly Option[], value: string) => string,
): string {
  const v = view.values;
  const join = (list: readonly Option[], values: string[]) => values.map((x) => labels(list, x)).join(', ');
  switch (row) {
    case 'name':
      return v.displayName;
    case 'headline':
      return v.headline;
    case 'about':
      return v.about;
    case 'links':
      return v.links.join(', ');
    case 'location':
      return [v.city, v.country ? labels([], v.country) : ''].filter(Boolean).join(', ');
    case 'participation':
      return [v.experience ? labels(EXPERIENCE_OPTIONS, v.experience) : '', join(INTENT_OPTIONS, v.intents)]
        .filter(Boolean)
        .join('; ');
    case 'skills':
      // C2.1: the per-skill list (self-assessed levels say so). Without it, the earlier answers.
      if (view.selfAssessed)
        return [describeSkills(view.selfAssessed), v.interests.length ? `Interests: ${join(INTEREST_OPTIONS, v.interests)}` : '']
          .filter(Boolean)
          .join('. ');
      return [
        v.skills.length ? `Skills: ${join(SKILL_OPTIONS, v.skills)}` : '',
        v.learning.length ? `Learning: ${join(LEARNING_OPTIONS, v.learning)}` : '',
        v.interests.length ? `Interests: ${join(INTEREST_OPTIONS, v.interests)}` : '',
      ]
        .filter(Boolean)
        .join('. ');
    case 'availability':
      return [v.hours ? labels(HOURS_OPTIONS, v.hours) : '', join(FREE_TIME_OPTIONS, v.freeTimes)]
        .filter(Boolean)
        .join('; ');
    case 'levels':
      return view.levels
        .filter((l) => l.level !== 'exploring')
        .map((l) => `${labels(SKILL_OPTIONS, l.skill)}: ${LEVEL_LABELS[l.level]}`)
        .join(', ');
    case 'reviewed_evidence':
      return view.reviewedEvidence.map((r) => r.title).join(', ');
  }
}

/** The label of an option value; for a country code (empty list), its English name. */
export function optionLabel(list: readonly Option[], value: string): string {
  if (list.length === 0) {
    try {
      return new Intl.DisplayNames(['en'], { type: 'region' }).of(value) ?? value;
    } catch {
      return value;
    }
  }
  return list.find((o) => o.value === value)?.label ?? value;
}
