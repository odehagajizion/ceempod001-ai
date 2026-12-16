import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/**
 * Crawling is allowed everywhere: pages that must stay out of search results say so with a noindex tag, which a
 * crawler can only read if it may open the page.
 */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${SITE.url}/sitemap.xml` };
}
