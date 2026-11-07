/**
 * Single source of truth for the platform's route map.
 *
 * `status: 'placeholder'` means the route exists so the structure is in place, but it has NO working
 * functionality: no authentication, no data, no forms. Placeholder pages say so on screen.
 * `plannedPhase` follows the phased plan in LANDING_PAGE_TECHNICAL_AUDIT.md section 11.2. It is a
 * proposal, not an approved schedule.
 */
export type RouteArea = 'marketing' | 'auth' | 'member' | 'guild';
export type RouteStatus = 'live' | 'placeholder';

export interface PlatformRoute {
  href: string;
  title: string;
  area: RouteArea;
  status: RouteStatus;
  /** What the area is for, in one sentence. */
  purpose: string;
  plannedPhase?: string;
}

export const ROUTES = {
  home: { href: '/', title: 'Landing page', area: 'marketing', status: 'live', purpose: 'Public introduction to Ceempod.' },
  signUp: { href: '/sign-up', title: 'Sign up', area: 'auth', status: 'placeholder', plannedPhase: 'Phase 3 (auth and profiles)', purpose: 'Create a Ceempod account.' },
  signIn: { href: '/sign-in', title: 'Sign in', area: 'auth', status: 'placeholder', plannedPhase: 'Phase 3 (auth and profiles)', purpose: 'Sign in to an existing Ceempod account.' },
  onboarding: { href: '/onboarding', title: 'Member onboarding', area: 'member', status: 'placeholder', plannedPhase: 'Phase 3 (auth and profiles)', purpose: 'Set up interests, goals, current skills and availability after signing up.' },
  dashboard: { href: '/dashboard', title: 'Dashboard', area: 'member', status: 'placeholder', plannedPhase: 'Phase 3 onwards', purpose: "A member's home: current pods, tasks, learning steps and next actions." },
  profile: { href: '/profile', title: 'Profile', area: 'member', status: 'placeholder', plannedPhase: 'Phase 3 (auth and profiles)', purpose: 'Interests, developing skills, contributions and evidence, subject to visibility settings.' },
  discover: { href: '/discover', title: 'Discover', area: 'member', status: 'placeholder', plannedPhase: 'Phase 5 (community and opportunities)', purpose: 'Find projects, ventures, people and opportunities that fit your goals.' },
  capability: { href: '/capability', title: 'Capability development', area: 'member', status: 'placeholder', plannedPhase: 'Not yet scheduled', purpose: 'Guided learning pathways, practice tasks, feedback and progress toward demonstrated competence.' },
  ventures: { href: '/ventures', title: 'Ventures and Pods', area: 'member', status: 'placeholder', plannedPhase: 'Phase 4 (pods and projects)', purpose: 'Ventures and projects, the Pods working on them, tasks, milestones and contributions.' },
  community: { href: '/community', title: 'Community', area: 'member', status: 'placeholder', plannedPhase: 'Phase 5 (community and opportunities)', purpose: 'Questions, progress updates, projects and resources shared between members.' },
  inbox: { href: '/inbox', title: 'Inbox', area: 'member', status: 'placeholder', plannedPhase: 'Phase 4 (basic notifications)', purpose: 'Messages and notifications.' },
  guild: { href: '/guild', title: 'Guild Command Centre', area: 'guild', status: 'placeholder', plannedPhase: 'Phase 5 (basic guild dashboard)', purpose: 'Guidance and governance: member overview, pod health, participation and proposal review, within defined permissions.' },
} as const satisfies Record<string, PlatformRoute>;

export type RouteKey = keyof typeof ROUTES;

/** Member application navigation, in display order. */
export const APP_NAV: readonly RouteKey[] = ['dashboard', 'discover', 'capability', 'ventures', 'community', 'inbox', 'profile', 'guild'];
