/**
 * The sign-up declarations' wording and messages (L2). NO imports, so client components (the sign-up form, onboarding)
 * can use it without pulling the policy registry or texts into the browser bundle. Server logic: ./declarations.ts.
 */
export const DECLARATIONS = [
  {
    id: 'age_18_plus',
    policy: 'age_eligibility',
    field: 'declare_age',
    versionField: 'version_age_eligibility',
    label: 'I confirm that I am 18 years of age or older.',
    missing: 'Confirm that you are 18 or older. Ceempod is for adults only at launch.',
  },
  {
    id: 'terms_agreement',
    policy: 'terms',
    field: 'declare_terms',
    versionField: 'version_terms',
    label: 'I have read and agree to Ceempod’s Terms of Service.',
    missing: 'Agree to the Terms of Service to create an account.',
  },
  {
    id: 'privacy_acknowledgement',
    policy: 'privacy',
    field: 'declare_privacy',
    versionField: 'version_privacy',
    label: 'I have read Ceempod’s Privacy Policy and understand how my personal data is processed.',
    missing: 'Confirm that you have read the Privacy Policy.',
  },
] as const satisfies readonly {
  id: string;
  policy: 'terms' | 'privacy' | 'age_eligibility';
  field: string;
  versionField: string;
  label: string;
  missing: string;
}[];

export type DeclarationField = (typeof DECLARATIONS)[number]['field'];
export type DeclarationPolicy = (typeof DECLARATIONS)[number]['policy'];

/** Shown when sign-up is closed because the required policies are not published (fail closed). */
export const SIGN_UP_CLOSED =
  'Sign-up is not open yet. It opens when Ceempod’s Terms of Service, Privacy Policy and Age and Eligibility Policy are published.';
