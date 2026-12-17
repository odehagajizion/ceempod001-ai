/**
 * Single source of truth for the platform's route map (Phase 2 A2, design handoff rev 3).
 *
 * `status: 'placeholder'` means the route exists so the structure is in place, but it has NO working
 * functionality: no authentication, no data, no forms. Placeholder pages say so on screen.
 * `status: 'interface'` means the screen is built and works in the browser, but the backend it needs is not
 * connected yet (accounts: batch C1; data: B1 database, blocked). Such screens say so on screen
 * (`data-backend-notice`) and never show sample data as real.
 * `plannedBatch` is shown on the placeholder page and refers to the Phase 2B readiness plan (docs/phase2/PHASE_2B_ENGINEERING_READINESS.md).
 */
export type RouteArea = 'marketing' | 'auth' | 'legal' | 'onboarding' | 'member' | 'account' | 'reviewer' | 'guild';
export type RouteStatus = 'live' | 'interface' | 'placeholder';

export interface PlatformRoute {
  href: string;
  title: string;
  area: RouteArea;
  status: RouteStatus;
  /** What the area is for, in one sentence. */
  purpose: string;
  plannedBatch?: string;
}

export const ROUTES = {
  home: { href: '/', title: 'Landing page', area: 'marketing', status: 'live', purpose: 'Public introduction to Ceempod.' },
  signUp: { href: '/sign-up', title: 'Sign up', area: 'auth', status: 'live', purpose: 'Create a Ceempod account. One account for everyone.' },
  signIn: { href: '/sign-in', title: 'Sign in', area: 'auth', status: 'live', purpose: 'Sign in to an existing Ceempod account.' },
  forgotPassword: { href: '/forgot-password', title: 'Reset your password', area: 'auth', status: 'live', purpose: 'Get a link to choose a new password.' },
  mfaStepUp: { href: '/auth/mfa', title: 'Confirm it’s you', area: 'auth', status: 'live', purpose: 'Enter the code from your authenticator app to continue (MFA step-up, spec v3).' },
  // L1 policy publishing: public, readable without signing in (lib/legal/policies.ts is the source of truth).
  legal: { href: '/legal', title: 'Ceempod policies', area: 'legal', status: 'live', purpose: 'Every Ceempod policy, with its version and effective date.' },
  legalTerms: { href: '/legal/terms', title: 'Terms of Service', area: 'legal', status: 'live', purpose: 'Terms of Service.' },
  legalPrivacy: { href: '/legal/privacy', title: 'Privacy Policy', area: 'legal', status: 'live', purpose: 'Privacy Policy.' },
  legalAge: { href: '/legal/age-eligibility', title: 'Age and Eligibility Policy', area: 'legal', status: 'live', purpose: 'Age and Eligibility Policy.' },
  legalRetention: { href: '/legal/data-retention', title: 'Data Retention and Erasure Policy', area: 'legal', status: 'live', purpose: 'Data Retention and Erasure Policy.' },
  legalCommunity: { href: '/legal/community-safety', title: 'Community and Safety Policy', area: 'legal', status: 'live', purpose: 'Community and Safety Policy.' },
  // L2: an existing member confirms the sign-up declarations (first publication, or a change that asks members to act).
  legalAccept: { href: '/legal/accept', title: 'Confirm your declarations', area: 'legal', status: 'live', purpose: 'Confirm the sign-up declarations against the policies in force (L2).' },
  resetPassword: { href: '/reset-password', title: 'Choose a new password', area: 'auth', status: 'live', purpose: 'Set a new password from a reset link.' },
  registerComplete: { href: '/register/complete', title: 'Finish creating your account', area: 'onboarding', status: 'live', purpose: 'Choose how you are joining and confirm the declarations, after your email address is confirmed.' },
  registerPayment: { href: '/register/payment', title: 'Pay your joining fee', area: 'onboarding', status: 'live', purpose: 'The one-off joining fee for individuals, paid on Paystack’s page after your email address is confirmed (P1).' },
  registerOrganisation: { href: '/register/organisation', title: 'Your organisation’s registration', area: 'onboarding', status: 'live', purpose: 'Where your organisation’s registration stands.' },
  onboarding: { href: '/onboarding', title: 'Onboarding', area: 'onboarding', status: 'live', purpose: 'A five-step onboarding after you sign up, saved to your account as you go. Your answers stay private.' },

  // The five destinations (handoff §1, §7)
  appHome: { href: '/home', title: 'Home', area: 'member', status: 'interface', plannedBatch: 'Data after batch C1 and the B1 database', purpose: 'Your next step, Pod updates and anything waiting for you.' },
  learn: { href: '/learn', title: 'Learn', area: 'member', status: 'live', purpose: 'One learning goal at a time, with evidence of your work saved to your account.' },
  discover: { href: '/discover', title: 'Discover', area: 'member', status: 'live', purpose: 'Find an open Pod and ask to join; ventures and pathways come later.' },
  pods: { href: '/pods', title: 'My Pods', area: 'member', status: 'live', purpose: 'Your Pods and your requests to join. Each Pod page is for its members only.' },
  podNew: { href: '/pods/new', title: 'Start a Pod', area: 'member', status: 'live', purpose: 'Start a Pod: its purpose, focus skills, seats and how it works. You become its Founder.' },
  inbox: { href: '/inbox', title: 'Inbox', area: 'member', status: 'live', purpose: 'Pod conversations and direct messages with people who share a Pod with you, with block. Reporting arrives with batch Fb.' },

  // Account menu (provisional placement, readiness plan GAP-09)
  profile: { href: '/profile', title: 'Profile', area: 'account', status: 'live', purpose: 'Your profile, saved to your account. Every part is private until you choose to share it.' },
  privacy: { href: '/settings/privacy', title: 'Privacy settings', area: 'account', status: 'live', purpose: 'Choose who can see each part of your profile. Sharing more asks first; every change is recorded.' },
  closeAccount: { href: '/settings/close-account', title: 'Close your account', area: 'account', status: 'live', purpose: 'Ask to close your account: what is erased and kept, a 14-day cooling-off, and cancelling (L3a).' },
  settingsLegal: { href: '/settings/legal', title: 'Legal', area: 'account', status: 'live', purpose: 'The policies that apply to your account, their versions and effective dates (L1).' },
  security: { href: '/settings/security', title: 'Security', area: 'account', status: 'live', purpose: 'Add or remove the authenticator app that protects Guild access (MFA, spec v3).' },
  accessLog: { href: '/settings/access-log', title: 'Access log', area: 'account', status: 'live', purpose: 'See who viewed or changed information about you, what they could see, and why.' },
  settings: { href: '/settings', title: 'Settings', area: 'account', status: 'interface', plannedBatch: 'Saving after batch C1', purpose: 'Profile, privacy, notifications and access log in one place.' },
  notificationSettings: { href: '/settings/notifications', title: 'Notification settings', area: 'account', status: 'interface', plannedBatch: 'In-app after batch C1; email waits for GAP-26', purpose: 'Choose what Ceempod tells you about.' },
  help: { href: '/help', title: 'Help and support', area: 'account', status: 'interface', plannedBatch: 'Support conversations wait for GAP-15', purpose: 'How Ceempod works and how to get help.' },
  notices: { href: '/notices', title: 'Notices', area: 'account', status: 'interface', plannedBatch: 'Batch G1–G4 (governance)', purpose: 'Removal notices, protective actions and appeal outcomes that concern you, with appeal routes.' },

  // Role-gated (shown only to people who hold the role; roles arrive in batch B2)
  reviewQueue: { href: '/review', title: 'Reviews', area: 'reviewer', status: 'live', purpose: 'Evidence assigned to you for review (D2). Reviewer role only.' },
  guildAssign: { href: '/guild/assign', title: 'Assign reviewers', area: 'guild', status: 'live', purpose: 'Assign completed evidence to a reviewer, with a conflict check (D2). Guild lead only.' },
  guildSafety: { href: '/guild/safety', title: 'Safety reports', area: 'guild', status: 'live', purpose: 'Reported messages: the Guild lead assigns an independent safety reviewer, who reads that one message and closes it with an outcome (Fb). Guild lead and safety reviewers only.' },
  guildClosures: { href: '/guild/closures', title: 'Account closures', area: 'guild', status: 'live', purpose: 'Account closure requests: carry one out after its 14 days, within the 30-day target (L3a). Guild lead only.' },
  guildPods: { href: '/guild/pods', title: 'Pods without a Founder', area: 'guild', status: 'live', purpose: 'Pods whose Founder left Ceempod: propose a member as interim lead, who decides (R-26b). Guild lead only.' },
  guildPeople: { href: '/guild/people', title: 'Guild people', area: 'guild', status: 'live', purpose: 'Who holds a role; find a person by exact email and grant or revoke a role with a reason (R-22). Guild lead only.' },
  guild: { href: '/guild', title: 'Guild Command Centre', area: 'guild', status: 'live', purpose: 'Venture application review for Guild reviewers and leads (H3); measures stay undecided (GAP-07).' },
  ventureApply: { href: '/ventures/apply', title: 'Apply with a venture', area: 'member', status: 'live', purpose: 'Propose a venture for Guild review (E1).' },
  ventureApplications: { href: '/ventures/applications', title: 'My applications', area: 'member', status: 'live', purpose: 'Your venture applications, their status and the Guild’s feedback (E1).' },

  // Deferred (kept in the architecture, not in the navigation; handoff §1)
  community: { href: '/community', title: 'Community', area: 'member', status: 'placeholder', plannedBatch: 'Deferred in the approved design (handoff rev 3); not scheduled', purpose: 'Questions, progress updates and resources shared between members. Deferred, not in the navigation.' },
} as const satisfies Record<string, PlatformRoute>;

export type RouteKey = keyof typeof ROUTES;

/** The five primary destinations, in order (handoff rev 3 §1, approved). */
export const PRIMARY_NAV = ['appHome', 'learn', 'discover', 'pods', 'inbox'] as const satisfies readonly RouteKey[];

/** Account menu entries (provisional placement until GAP-09 is decided). */
export const ACCOUNT_NAV = ['profile', 'settings', 'privacy', 'security', 'settingsLegal', 'accessLog', 'notices', 'help'] as const satisfies readonly RouteKey[];

/** Roles that see the Guild entry. Roles are separate from the account (handoff §8.2); none exist until batch B2. */
export const GUILD_ROLES = ['guild_reviewer', 'guild_safety_reviewer', 'guild_lead'] as const;
export type Role = 'reviewer' | (typeof GUILD_ROLES)[number];

/** Old Phase 1 paths, redirected permanently (308) to the new structure. */
export const LEGACY_REDIRECTS: ReadonlyArray<{ source: string; destination: string }> = [
  { source: '/dashboard', destination: '/home' },
  { source: '/capability', destination: '/learn' },
  { source: '/ventures', destination: '/pods' },
];
