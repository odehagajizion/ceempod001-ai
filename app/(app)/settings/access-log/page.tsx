import type { Metadata } from 'next';
import { AccessLog } from '@/features/account/AccessLog';
import { decodeCursor, parseFilter } from '@/lib/access-log';
import { loadAccessLog } from '@/lib/access-log-data';
import { ROUTES } from '@/lib/routes';
import { requireViewer } from '@/lib/viewer';

export const metadata: Metadata = { title: ROUTES.accessLog.title };

/** Access log (C4): the member's own entries only, from the database view; filters and paging from the URL. */
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; before?: string }>;
}) {
  const viewer = await requireViewer('/settings/access-log');
  const params = await searchParams;
  const filter = parseFilter(params.filter);
  const before = decodeCursor(params.before);
  const result = await loadAccessLog(viewer, filter, before);
  return <AccessLog result={result} filter={filter} timeZone={viewer.timeZone} paged={before !== null} />;
}
