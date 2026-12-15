import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/** The landing page is the only indexable page: the app, sign-in and unpublished policies are all noindex. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE.url}/` }];
}
