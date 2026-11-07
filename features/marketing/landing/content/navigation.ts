/**
 * Landing-page link targets. All are in-page anchors, exactly as on the Phase 0 page.
 *
 * Approved Phase 0 repoints (F-06), preserved here:
 *   #capability -> #ecosystem, #venture -> #ecosystem, #guild -> #paths, #about -> #why
 *
 * Known placeholders with no target yet (see docs/phase0/F-06-dead-links-proposal.md and
 * tests/known-placeholder-links.json): #signin, #idea, #opportunities, #guidelines, #help,
 * #privacy, #terms, #cookies. They are deliberately NOT pointed at the new placeholder routes:
 * repointing them needs a separate decision.
 */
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
      { label: 'Get Started', href: '#start' },
      { label: 'Sign In', href: '#signin' },
      { label: 'Bring an Idea', href: '#idea' },
      { label: 'Explore Opportunities', href: '#opportunities' },
    ],
  },
  {
    title: 'Ecosystem',
    links: [
      { label: 'About Ceempod', href: '#why' },
      { label: 'Guild', href: '#paths' },
      { label: 'Community Guidelines', href: '#guidelines' },
      { label: 'Help & Support', href: '#help' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy Policy', href: '#privacy' },
      { label: 'Terms of Service', href: '#terms' },
      { label: 'Cookie Policy', href: '#cookies' },
    ],
  },
];
