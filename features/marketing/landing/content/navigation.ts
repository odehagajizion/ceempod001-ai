/**
 * Landing-page link targets. In-page links stay on this site; participation links open the Ceempod app.
 *
 * Approved Phase 0 repoints (F-06), preserved here:
 *   #capability -> #ecosystem, #venture -> #ecosystem, #guild -> #paths, #about -> #why
 *
 * Policy links open the app's public policy pages, which say "Not yet published" themselves until a policy is.
 * There is no separate Cookie Policy: cookies are covered by the Privacy Policy. Participation links use confirmed
 * app routes.
 */
/** Registration. /sign-up asks how someone wants to join; `?as=` opens that category's form directly (R1). */
export const SIGN_UP_URL = 'https://app.ceempod.com/sign-up';
export const JOIN_URLS = {
  individual: `${SIGN_UP_URL}?as=individual`,
  organisation: `${SIGN_UP_URL}?as=organisation`,
} as const;

export interface NavLink { label: string; href: string }

export const PRIMARY_NAV: readonly NavLink[] = [
  { label: 'How It Works', href: '#how' },
  { label: 'Explore the Ecosystem', href: '#ecosystem' },
  { label: 'For Members', href: '#members' },
  { label: 'Community', href: '#community' },
  { label: 'About', href: '#why' },
];

export const FOOTER_NAV: readonly { title: string; links: readonly NavLink[] }[] = [
  {
    title: 'Explore',
    links: [
      { label: 'How It Works', href: '#how' },
      { label: 'Capability Development', href: '#ecosystem' },
      { label: 'Venture Building', href: '#ecosystem' },
      { label: 'Community', href: '#community' },
      { label: 'Member Profiles', href: '#members' },
    ],
  },
  {
    title: 'Participate',
    links: [
      { label: 'Get Started', href: SIGN_UP_URL },
      { label: 'Sign In', href: 'https://app.ceempod.com/sign-in' },
      { label: 'Bring an Idea', href: 'https://app.ceempod.com/ventures/apply' },
      { label: 'Browse Pods', href: 'https://app.ceempod.com/discover' },
    ],
  },
  {
    title: 'Ecosystem',
    links: [
      { label: 'About Ceempod', href: '#why' },
      { label: 'Guild', href: '#paths' },
      { label: 'Community Guidelines', href: 'https://app.ceempod.com/legal/community-safety' },
      { label: 'Help & Support', href: 'https://app.ceempod.com/help' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy Policy', href: 'https://app.ceempod.com/legal/privacy' },
      { label: 'Terms of Service', href: 'https://app.ceempod.com/legal/terms' },
      { label: 'All Policies', href: 'https://app.ceempod.com/legal' },
    ],
  },
];
