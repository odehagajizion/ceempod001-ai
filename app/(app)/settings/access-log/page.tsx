import type { Metadata } from 'next';
import { PlaceholderPage } from '@/components/placeholder/PlaceholderPage';
import { ROUTES } from '@/lib/routes';

export const metadata: Metadata = { title: ROUTES.accessLog.title };

export default function Page() {
  return <PlaceholderPage route="accessLog" />;
}
