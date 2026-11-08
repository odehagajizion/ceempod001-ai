import type { Metadata } from 'next';
import Link from 'next/link';
import { FocusedLayout } from '@/components/layouts/FocusedLayout';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false, follow: false } };

export default function NotFound() {
  return (
    <FocusedLayout>
      <div>
        <h1>Page not found</h1>
        <p>This page does not exist.</p>
        <p><Link href="/" className="cp-target-link">Back to the Ceempod home page</Link></p>
      </div>
    </FocusedLayout>
  );
}
