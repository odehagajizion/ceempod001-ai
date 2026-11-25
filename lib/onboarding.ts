/**
 * Onboarding (batch C2; C2 spec v1, approved 19 Nov 2026; R-07). Pure: no React, no storage, no network.
 *
 * The fields are the Onboarding board's (C-1), saved to the member's account one step at a time (C-10). The
 * database is the authority: migration 20261122120000 checks every value against the same lists
 * (tests/unit/onboarding.test.ts compares them), takes the member from the session, and audits completion.
 * This module only shapes the screens and refuses obviously wrong input before it is sent.
 *
 * Required to finish (C-3): a display name, a time zone (always pre-filled) and the conduct-code tick.
 * Everything else is optional. All answers are private to the member until C3 (C-9).
 */

export interface Option {
  value: string;
  label: string;
}

export const STEPS = [
  { n: 1, id: 'basics', title: 'Tell us the basics' },
  { n: 2, id: 'experience', title: 'How much experience do you have?' },
  { n: 3, id: 'skills', title: 'Skills and interests' },
  { n: 4, id: 'time', title: 'When can you take part?' },
  { n: 5, id: 'conduct', title: 'Before you join' },
] as const;
export type StepNumber = (typeof STEPS)[number]['n'];
/** Steps whose answers are saved by save_onboarding_step (step 5 is completion). */
export type SavedStep = 1 | 2 | 3 | 4;

// C-2: "Mentor others" is not offered (R-05: no Mentor role).
export const INTENT_OPTIONS: readonly Option[] = [
  { value: 'learn_skills', label: 'Learn new skills' },
  { value: 'join_pod', label: 'Join a Pod' },
  { value: 'start_venture', label: 'Start a venture' },
];
export const EXPERIENCE_OPTIONS: readonly Option[] = [
  { value: 'just_starting', label: 'Just starting' },
  { value: 'some_basics', label: 'Some basics' },
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'experienced', label: 'Experienced' },
];
/**
 * C2.2: THE skill catalogue, used everywhere (self-assessment, learning goals, evidence, reviewed levels, Pods, Discover,
 * profile). It equals private.onboarding_list('skills') exactly, values and order (tests/unit/onboarding.test.ts compares
 * them with the latest migration). Keys never change; new skills are added at the end.
 */
export const SKILL_OPTIONS: readonly Option[] = [
  { value: 'writing', label: 'Writing' },
  { value: 'design', label: 'Design' },
  { value: 'front_end', label: 'Front-end' },
  { value: 'back_end', label: 'Back-end' },
  { value: 'data', label: 'Data' },
  { value: 'research', label: 'Research' },
  { value: 'marketing', label: 'Marketing' },
  { value: 'project_help', label: 'Project help' },
  { value: 'product', label: 'Product management' },
  { value: 'business', label: 'Business and entrepreneurship' },
];
export const LEARNING_OPTIONS: readonly Option[] = [
  { value: 'user_research', label: 'User research' },
  { value: 'product_design', label: 'Product design' },
  { value: 'data_analysis', label: 'Data analysis' },
  { value: 'building_apps', label: 'Building apps' },
  { value: 'leading_team', label: 'Leading a team' },
];
export const INTEREST_OPTIONS: readonly Option[] = [
  { value: 'local_markets', label: 'Local markets' },
  { value: 'health', label: 'Health' },
  { value: 'education', label: 'Education' },
  { value: 'farming', label: 'Farming' },
  { value: 'climate', label: 'Climate' },
];
// C-8: the board's four ranges.
export const HOURS_OPTIONS: readonly Option[] = [
  { value: '3_5', label: '3 to 5 hours a week' },
  { value: '5_8', label: '5 to 8 hours a week' },
  { value: '8_12', label: '8 to 12 hours a week' },
  { value: '12_plus', label: 'More than 12 hours a week' },
];
export const FREE_TIME_OPTIONS: readonly Option[] = [
  { value: 'weekday_mornings', label: 'Weekday mornings' },
  { value: 'weekday_evenings', label: 'Weekday evenings' },
  { value: 'weekends', label: 'Weekends' },
];

/** ISO 3166-1 alpha-2, the same list as private.onboarding_list('countries') (C-6). */
export const COUNTRY_CODES = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW ' +
  'BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI ' +
  'FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN ' +
  'IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME ' +
  'MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF ' +
  'PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV ' +
  'SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE ' +
  'YT ZA ZM ZW'
).split(' ');

/** Countries with English names, sorted by name, for the picker. */
export function countryOptions(): Option[] {
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  return COUNTRY_CODES.map((c) => ({ value: c, label: names.of(c) ?? c })).sort((a, b) =>
    a.label.localeCompare(b.label, 'en'),
  );
}

export const LIMITS = { displayName: 50, city: 60, intro: 140 } as const;

/** The conduct-code version members accept now (C-4); equals private.current_conduct_version(). */
export const CONDUCT_VERSION = 'draft-1';
/** DRAFT conduct points (C-4): placeholder text until the founder supplies the approved code. */
export const CONDUCT_POINTS_DRAFT: readonly string[] = [
  'Treat everyone with respect, whatever their background or experience.',
  'Give honest, specific feedback about the work, never about the person.',
  'Keep other members’ information private unless they choose to share it.',
  'Do your own work, and say clearly when you had help.',
  'Report harm or abuse so it can be dealt with safely.',
];

/* ------------------------------------------------------------------------------------------ time zones */

/** C-5 default when the browser's zone is unknown: West Africa Time. */
export const DEFAULT_TIME_ZONE = 'Africa/Lagos';
/** Shown first in the picker (C-5). */
export const FEATURED_TIME_ZONES = ['Africa/Lagos', 'Africa/Accra', 'Africa/Nairobi'] as const;

/** Every IANA zone this runtime knows. The database has the final say (pg_timezone_names). */
export function knownTimeZones(): string[] {
  const all = (
    Intl as unknown as { supportedValuesOf?: (k: string) => string[] }
  ).supportedValuesOf?.('timeZone');
  const list = Array.isArray(all) ? all : [];
  return [...new Set([...FEATURED_TIME_ZONES, ...list])];
}

/** A zone name in IANA form that this runtime can format with. */
export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 64) return false;
  if (!/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(value)) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The browser's zone if valid, otherwise WAT (C-5). */
export function preferredTimeZone(detected: unknown): string {
  return isTimeZone(detected) ? detected : DEFAULT_TIME_ZONE;
}

/** A time zone's label for the picker, e.g. "Africa/Lagos (GMT+1)". */
export function timeZoneLabel(zone: string, at = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'shortOffset' })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')?.value;
    return part ? `${zone.replace(/_/g, ' ')} (${part})` : zone.replace(/_/g, ' ');
  } catch {
    return zone;
  }
}

/* --------------------------------------------------------------------------------------- answers */

export interface Answers {
  displayName: string;
  country: string;
  city: string;
  intro: string;
  intents: string[];
  experience: string;
  skills: string[];
  learning: string[];
  interests: string[];
  timeZone: string;
  hours: string;
  freeTimes: string[];
}

export const EMPTY_ANSWERS: Answers = {
  displayName: '',
  country: '',
  city: '',
  intro: '',
  intents: [],
  experience: '',
  skills: [],
  learning: [],
  interests: [],
  timeZone: '',
  hours: '',
  freeTimes: [],
};

export type StepErrors = Partial<Record<keyof Answers, string>>;

const allowed = (options: readonly Option[]) => new Set(options.map((o) => o.value));
const SETS = {
  intents: allowed(INTENT_OPTIONS),
  experience: allowed(EXPERIENCE_OPTIONS),
  skills: allowed(SKILL_OPTIONS),
  learning: allowed(LEARNING_OPTIONS),
  interests: allowed(INTEREST_OPTIONS),
  hours: allowed(HOURS_OPTIONS),
  freeTimes: allowed(FREE_TIME_OPTIONS),
  countries: new Set(COUNTRY_CODES),
};

const CONTROL = /[\u0000-\u001f\u007f]/;
function lineError(
  value: string,
  max: number,
  required: boolean,
  what: string,
): string | undefined {
  const v = value.trim();
  if (v === '') return required ? `Enter ${what}.` : undefined;
  if (v.length > max) return `Use ${max} characters or fewer.`;
  if (CONTROL.test(v)) return 'Remove the special characters.';
  return undefined;
}
const choicesOk = (values: readonly string[], set: Set<string>) =>
  values.every((v) => set.has(v)) && new Set(values).size === values.length;

/** Validation for one step's answers. An empty object means the step can be saved. */
export function validateStep(step: StepNumber, a: Answers): StepErrors {
  const e: StepErrors = {};
  if (step === 1) {
    const name = lineError(
      a.displayName,
      LIMITS.displayName,
      true,
      'the name you want other members to see',
    );
    if (name) e.displayName = name;
    if (a.country !== '' && !SETS.countries.has(a.country))
      e.country = 'Choose a country from the list.';
    const city = lineError(a.city, LIMITS.city, false, 'a city');
    if (city) e.city = city;
    const intro = lineError(a.intro, LIMITS.intro, false, 'a line about you');
    if (intro) e.intro = intro;
    if (!choicesOk(a.intents, SETS.intents)) e.intents = 'Choose from the options shown.';
  }
  if (step === 2 && a.experience !== '' && !SETS.experience.has(a.experience))
    e.experience = 'Choose from the options shown.';
  if (step === 3) {
    if (!choicesOk(a.skills, SETS.skills)) e.skills = 'Choose from the options shown.';
    if (!choicesOk(a.learning, SETS.learning)) e.learning = 'Choose from the options shown.';
    if (!choicesOk(a.interests, SETS.interests)) e.interests = 'Choose from the options shown.';
  }
  if (step === 4) {
    if (!isTimeZone(a.timeZone)) e.timeZone = 'Choose your time zone.';
    if (a.hours !== '' && !SETS.hours.has(a.hours)) e.hours = 'Choose from the options shown.';
    if (!choicesOk(a.freeTimes, SETS.freeTimes)) e.freeTimes = 'Choose from the options shown.';
  }
  return e;
}

const orNull = (s: string) => (s.trim() === '' ? null : s.trim());

/** The JSON object save_onboarding_step(step, answers) expects: only that step's keys. */
export function stepPayload(step: SavedStep, a: Answers): Record<string, string | string[] | null> {
  switch (step) {
    case 1:
      return {
        display_name: a.displayName.trim(),
        country: orNull(a.country),
        city: orNull(a.city),
        intro: orNull(a.intro),
        intents: a.intents,
      };
    case 2:
      return { experience: orNull(a.experience) };
    case 3:
      return { skills: a.skills, learning: a.learning, interests: a.interests };
    case 4:
      return { time_zone: a.timeZone, hours: orNull(a.hours), free_times: a.freeTimes };
  }
}

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const list = (v: unknown, set: Set<string>) =>
  Array.isArray(v)
    ? [...new Set(v.filter((x): x is string => typeof x === 'string' && set.has(x)))]
    : [];

/** Answers read from a submitted form (untrusted): unknown values dropped, strings length-limited. */
export function answersFromForm(form: FormData): Answers {
  const one = (k: string) => str(form.get(k));
  const many = (k: string, set: Set<string>) => list(form.getAll(k), set);
  return {
    displayName: one('displayName'),
    country: one('country'),
    city: one('city'),
    intro: one('intro'),
    intents: many('intents', SETS.intents),
    experience: one('experience'),
    skills: many('skills', SETS.skills),
    learning: many('learning', SETS.learning),
    interests: many('interests', SETS.interests),
    timeZone: one('timeZone'),
    hours: one('hours'),
    freeTimes: many('freeTimes', SETS.freeTimes),
  };
}

/** Database rows to answers (rows come from RLS-limited reads of the member's own data). */
export function answersFromRows(
  row: Record<string, unknown> | null,
  displayName: unknown,
  timeZone: unknown,
): Answers {
  const r = row ?? {};
  return {
    displayName: str(displayName, LIMITS.displayName),
    country: SETS.countries.has(str(r.country)) ? str(r.country) : '',
    city: str(r.city, LIMITS.city),
    intro: str(r.intro, LIMITS.intro),
    intents: list(r.intents, SETS.intents),
    experience: SETS.experience.has(str(r.experience)) ? str(r.experience) : '',
    skills: list(r.skills, SETS.skills),
    learning: list(r.learning, SETS.learning),
    interests: list(r.interests, SETS.interests),
    timeZone: isTimeZone(timeZone) ? timeZone : '',
    hours: SETS.hours.has(str(r.hours)) ? str(r.hours) : '',
    freeTimes: list(r.free_times, SETS.freeTimes),
  };
}

/** Where to resume (C-10): the step after the last one saved; step 1 when nothing is saved yet. */
export function resumeStep(lastSaved: unknown): StepNumber {
  const n = typeof lastSaved === 'number' && Number.isInteger(lastSaved) ? lastSaved : 0;
  return Math.min(Math.max(n + 1, 1), 5) as StepNumber;
}

/* ------------------------------------------------------------------------- times in the member's zone */

/** A date and time in the member's zone (C-14); UTC when the zone is unknown. */
export function formatInZone(
  iso: string | Date,
  zone: string | null | undefined,
  style: 'date' | 'date-time' = 'date-time',
): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  const timeZone = isTimeZone(zone) ? zone : 'UTC';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    ...(style === 'date-time' ? { hour: '2-digit', minute: '2-digit', timeZoneName: 'short' } : {}),
    timeZone,
  }).format(d);
}
