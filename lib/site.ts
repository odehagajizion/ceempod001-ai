export const SITE = {
  name: 'Ceempod',
  legalName: 'Ceempod Technologies Limited',
  /**
   * The public address of the landing page: the base for its canonical URL, share image and sitemap. A fixed value
   * on purpose, because app.ceempod.com and previews serve the same page and must all name this one as the original.
   * (SITE_URL is a different thing: the address of the running app, used for sign-in.)
   */
  url: 'https://ceempod.com',
  /** Exact landing-page title from the Phase 0 page. */
  landingTitle: 'Ceempod: Real-world experience. Built together.',
  description:
    'Ceempod is a professional experience and collaboration ecosystem where individuals learn through practical work in small Pods, build evidence of their contributions, and connect with organisations as the ecosystem develops.',
} as const;

/** schema.org Organization for the landing page. Only facts already stated on the page. */
export const ORGANISATION_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: SITE.name,
  legalName: SITE.legalName,
  url: `${SITE.url}/`,
  logo: `${SITE.url}/apple-icon.png`,
  description: SITE.description,
} as const;
