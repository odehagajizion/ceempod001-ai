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
export type RouteArea = 'marketing' | 'auth' | 'onboarding' | 'member' | 'account' | 'reviewer' | 'guild';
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
  resetPassword: { href: '/reset-password', title: 'Choose a new password', area: 'auth', status: 'live', purpose: 'Set a new password from a reset link.' },
  onboarding: { href: '/onboarding', title: 'Onboarding', area: 'onboarding', status: 'live', purpose: 'A five-step onboarding after you sign up, saved to your account as you go. Your answers stay private.' },

  // The five destinations (handoff §1, §7)
  appHome: { href: '/home', title: 'Home', area: 'member', status: 'interface', plannedBatch: 'Data after batch C1 and the B1 database', purpose: 'Your next step, Pod updates and anything waiting for you.' },
  learn: { href: '/learn', title: 'Learn', area: 'member', status: 'live', purpose: 'One learning goal at a time, with evidence of your work saved to your account.' },
  discover: { href: '/discover', title: 'Discover', area: 'member', status: 'interface', plannedBatch: 'Listings after batch C1, the B1 database and the Pod Engine (E2–E3); ventures in E1', purpose: 'Find open Pods to join; later, beginner tasks and ventures.' },
  pods: { href: '/pods', title: 'My Pods', area: 'member', status: 'interface', plannedBatch: 'Data after batch C1 and the B1 database; suggestions with the Pod Engine (E2–E3)', purpose: 'Your Pods and their workspaces; before you join one, explained Pod suggestions.' },
  projectPlan: { href: '/pods/plan', title: 'Plan a project', area: 'member', status: 'interface', plannedBatch: 'Sharing with a Pod after batch C1 and the B1 database', purpose: 'Objectives, milestones and a work board with evidence for a Pod project.' },
  podNew: { href: '/pods/new', title: 'Start a Pod', area: 'member', status: 'interface', plannedBatch: 'Saving after batch C1 and the B1 database', purpose: 'Describe a new Pod: purpose, shape and the responsibilities it needs.' },
  inbox: { href: '/inbox', title: 'Inbox', area: 'member', status: 'interface', plannedBatch: 'Batch F1–F4 (messaging, report, block)', purpose: 'Pod, direct and support conversations, with report and block.' },

  // Account menu (provisional placement, readiness plan GAP-09)
  profile: { href: '/profile', title: 'Profile', area: 'account', status: 'live', purpose: 'Your profile, saved to your account. Every part is private until you choose to share it.' },
  privacy: { href: '/settings/privacy', title: 'Privacy settings', area: 'account', status: 'live', purpose: 'Choose who can see each part of your profile. Sharing more asks first; every change is recorded.' },
  security: { href: '/settings/security', title: 'Security', area: 'account', status: 'live', purpose: 'Add or remove the authenticator app that protects Guild access (MFA, spec v3).' },
  accessLog: { href: '/settings/access-log', title: 'Access log', area: 'account', status: 'live', purpose: 'See who viewed or changed information about you, what they could see, and why.' },
  settings: { href: '/settings', title: 'Settings', area: 'account', status: 'interface', plannedBatch: 'Saving after batch C1', purpose: 'Profile, privacy, notifications and access log in one place.' },
  notificationSettings: { href: '/settings/notifications', title: 'Notification settings', area: 'account', status: 'interface', plannedBatch: 'In-app after batch C1; email waits for GAP-26', purpose: 'Choose what Ceempod tells you about.' },
  help: { href: '/help', title: 'Help and support', area: 'account', status: 'interface', plannedBatch: 'Support conversations wait for GAP-15', purpose: 'How Ceempod works and how to get help.' },
  notices: { href: '/notices', title: 'Notices', area: 'account', status: 'interface', plannedBatch: 'Batch G1–G4 (governance)', purpose: 'Removal notices, protective actions and appeal outcomes that concern you, with appeal routes.' },

  // Role-gated (shown only to people who hold the role; roles arrive in batch B2)
  reviewQueue: { href: '/review', title: 'Reviews', area: 'reviewer', status: 'live', purpose: 'Evidence assigned to you for review (D2). Reviewer role only.' },
  guildAssign: { href: '/guild/assign', title: 'Assign reviewers', area: 'guild', status: 'live', purpose: 'Assign completed evidence to a reviewer, with a conflict check (D2). Guild lead only.' },
  guild: { href: '/guild', title: 'Guild Command Centre', area: 'guild', status: 'interface', plannedBatch: 'Roles in batch B2; data after C1 and the B1 database; measures in H1–H3 (GAP-07)', purpose: 'Venture application review for Guild roles; measures, people and other operations later, within defined permissions.' },
  ventureApply: { href: '/ventures/apply', title: 'Apply with a venture', area: 'member', status: 'interface', plannedBatch: 'Sending after batch C1 and the B1 database', purpose: 'Propose a venture for Guild review.' },
  ventureApplications: { href: '/ventures/applications', title: 'My applications', area: 'member', status: 'interface', plannedBatch: 'Data after batch C1 and the B1 database', purpose: 'Your venture applications, their status and the Guild’s feedback.' },

  // Deferred (kept in the architecture, not in the navigation; handoff §1)
  community: { href: '/community', title: 'Community', area: 'member', status: 'placeholder', plannedBatch: 'Deferred in the approved design (handoff rev 3); not scheduled', purpose: 'Questions, progress updates and resources shared between members. Deferred, not in the navigation.' },
} as const satisfies Record<string, PlatformRoute>;

export type RouteKey = keyof typeof ROUTES;

/** The five primary destinations, in order (handoff rev 3 §1, approved). */
export const PRIMARY_NAV = ['appHome', 'learn', 'discover', 'pods', 'inbox'] as const satisfies readonly RouteKey[];

/** Account menu entries (provisional placement until GAP-09 is decided). */
export const ACCOUNT_NAV = ['profile', 'settings', 'privacy', 'security', 'accessLog', 'notices', 'help'] as const satisfies readonly RouteKey[];

/** Roles that see the Guild entry. Roles are separate from the account (handoff §8.2); none exist until batch B2. */
export const GUILD_ROLES = ['guild_reviewer', 'guild_safety_reviewer', 'guild_lead'] as const;
export type Role = 'reviewer' | (typeof GUILD_ROLES)[number];

/** Old Phase 1 paths, redirected permanently (308) to the new structure. */
export const LEGACY_REDIRECTS: ReadonlyArray<{ source: string; destination: string }> = [
  { source: '/dashboard', destination: '/home' },
  { source: '/capability', destination: '/learn' },
  { source: '/ventures', destination: '/pods' },
];
