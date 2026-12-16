/**
 * Landing-page link targets. In-page links stay on this site; everything else opens the Ceempod app.
 *
 * Only link to app routes that exist and are not placeholders (lib/routes.ts). tests/unit/landing.test.ts checks
 * this, and tests/checks.mjs opens every link. There is no Cookie Policy and no Community feature, so neither is
 * linked. Policy pages are public and say so themselves while a policy is not yet published.
 */
export interface NavLink { label: string; href: string }

export const PRIMARY_NAV: readonly NavLink[] = [
  { label: 'How It Works', href: '#how' },
  { label: 'Explore the Ecosystem', href: '#ecosystem' },
  { label: 'For Members', href: '#members' },
  { label: 'About', href: '#why' },
];

export const FOOTER_NAV: readonly { title: string; links: readonly NavLink[] }[] = [
  {
    title: 'Explore',
    links: [
      { label: 'How It Works', href: '#how' },
      { label: 'Capability Development', href: '#ecosystem' },
      { label: 'Venture Building', href: '#ecosystem' },
      { label: 'Pods', href: '#pods' },
      { label: 'Member Profiles', href: '#members' },
    ],
  },
  {
    title: 'Participate',
    links: [
      { label: 'Get Started', href: 'https://app.ceempod.com/sign-up' },
      { label: 'Sign In', href: 'https://app.ceempod.com/sign-in' },
      { label: 'Bring an Idea', href: 'https://app.ceempod.com/ventures/apply' },
      { label: 'Find a Pod', href: 'https://app.ceempod.com/discover' },
    ],
  },
  {
    title: 'Ecosystem',
    links: [
      { label: 'About Ceempod', href: '#why' },
      { label: 'Guild', href: '#paths' },
      { label: 'Help & Support', href: 'https://app.ceempod.com/help' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy Policy', href: 'https://app.ceempod.com/legal/privacy' },
      { label: 'Terms of Service', href: 'https://app.ceempod.com/legal/terms' },
      { label: 'Community and Safety', href: 'https://app.ceempod.com/legal/community-safety' },
      { label: 'All Policies', href: 'https://app.ceempod.com/legal' },
    ],
  },
];
