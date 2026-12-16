/**
 * Registration rules (R1), shared by the forms, the server actions and the tests. Pure: no network, no environment.
 * The database checks everything again (complete_registration, 20261216120000). Nothing here grants access: the
 * category is what a person says about themselves, not a role.
 */
export const ACCOUNT_CATEGORIES = ['individual', 'organisation'] as const;
export type AccountCategory = (typeof ACCOUNT_CATEGORIES)[number];

export const parseCategory = (v: unknown): AccountCategory | null =>
  (ACCOUNT_CATEGORIES as readonly unknown[]).includes(v) ? (v as AccountCategory) : null;

/** Must equal the check in the database (a unit test compares them). */
export const ORGANISATION_CATEGORIES = [
  { value: 'company', label: 'Company / Established Business' },
  { value: 'startup', label: 'Startup / Early-stage Venture' },
  { value: 'ngo', label: 'NGO / Development Organisation' },
  { value: 'education', label: 'Educational Institution' },
  { value: 'other', label: 'Other eligible organisation' },
] as const;

export const LIMITS = { fullName: 120, name: 120, position: 80, website: 200, description: 600, email: 254 } as const;

export interface RegistrationDetails {
  category: AccountCategory;
  fullName: string;
  /** Empty strings for an individual. */
  orgName: string;
  orgCategory: string;
  orgEmail: string;
  orgPosition: string;
  orgWebsite: string;
  orgDescription: string;
}

/** The form field names, which are also the element ids (`reg-<name>`), in the order the form shows them. */
export const FIELD_ORDER = [
  'orgName',
  'orgCategory',
  'orgEmail',
  'fullName',
  'orgPosition',
  'orgWebsite',
  'orgDescription',
] as const;
export type RegistrationField = (typeof FIELD_ORDER)[number];
export type RegistrationErrors = Partial<Record<RegistrationField, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WEBSITE = /^https?:\/\/[^\s/]+\.\S+$/;
const CONTROL = /[\u0000-\u001f\u007f]/;
const CONTROL_MULTILINE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

/** Reads the fields from a submitted form. An individual's organisation fields are always dropped. */
export function readRegistration(
  form: { get(name: string): unknown },
  category: AccountCategory,
): RegistrationDetails {
  const text = (name: string) => {
    const v = form.get(name);
    return typeof v === 'string' ? v.trim() : '';
  };
  const org = (name: string) => (category === 'organisation' ? text(name) : '');
  return {
    category,
    fullName: text('fullName'),
    orgName: org('orgName'),
    orgCategory: org('orgCategory'),
    orgEmail: org('orgEmail').toLowerCase(),
    orgPosition: org('orgPosition'),
    orgWebsite: org('orgWebsite'),
    orgDescription: org('orgDescription').replace(/\r\n/g, '\n'),
  };
}

export function validateRegistration(d: RegistrationDetails): RegistrationErrors {
  const e: RegistrationErrors = {};
  const line = (field: RegistrationField, max: number, missing: string) => {
    const v = d[field];
    if (!v) e[field] = missing;
    else if ([...v].length > max) e[field] = `Use at most ${max} characters.`;
    else if (CONTROL.test(v)) e[field] = 'Use one line of ordinary text.';
  };
  line('fullName', LIMITS.fullName, 'Enter your full name.');
  if (d.category !== 'organisation') return e;
  line('orgName', LIMITS.name, 'Enter the organisation’s name.');
  if (!ORGANISATION_CATEGORIES.some((c) => c.value === d.orgCategory))
    e.orgCategory = 'Choose the kind of organisation.';
  if (!EMAIL.test(d.orgEmail) || d.orgEmail.length > LIMITS.email)
    e.orgEmail = 'Enter an email address like name@example.com.';
  line('orgPosition', LIMITS.position, 'Enter your position in the organisation.');
  if (d.orgWebsite && (!WEBSITE.test(d.orgWebsite) || d.orgWebsite.length > LIMITS.website))
    e.orgWebsite = 'Enter a web address that starts with https://, or leave this empty.';
  if (!d.orgDescription) e.orgDescription = 'Describe the organisation in a few sentences.';
  else if ([...d.orgDescription].length > LIMITS.description)
    e.orgDescription = `Use at most ${LIMITS.description} characters.`;
  else if (CONTROL_MULTILINE.test(d.orgDescription)) e.orgDescription = 'Use ordinary text.';
  return e;
}

/** The organisation details as complete_registration() takes them; null for an individual. */
export function organisationPayload(d: RegistrationDetails) {
  if (d.category !== 'organisation') return null;
  return {
    name: d.orgName,
    category: d.orgCategory,
    official_email: d.orgEmail,
    contact_position: d.orgPosition,
    website: d.orgWebsite || null,
    description: d.orgDescription,
  };
}

/** Where a person goes once their registration is complete. */
export const afterRegistration = (category: AccountCategory) =>
  category === 'organisation' ? '/register/organisation' : '/onboarding';
