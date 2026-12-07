import { adminFetchJson } from '@/lib/api';
import InquiriesInbox from '@/components/admin/InquiriesInbox';

export const dynamic = 'force-dynamic';

// Filters live in the URL so a view (e.g. "new leads, last 7 days") can be bookmarked.
const KEYS = ['page', 'q', 'status', 'range', 'type', 'verified'];

export default async function InquiriesPage({ searchParams }) {
  const query = Object.fromEntries(KEYS.map((k) => [k, searchParams[k] || '']));
  query.page = String(Math.max(1, Number(query.page) || 1));
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();

  let data;
  try {
    data = await adminFetchJson(`/admin/inquiries?${qs}`);
  } catch (e) {
    data = { error: e.message };
  }

  return (
    <InquiriesInbox
      query={query}
      inquiries={data.inquiries || []}
      total={data.total || 0}
      page={data.page || Number(query.page)}
      perPage={data.perPage || 50}
      totalPages={data.totalPages || 1}
      statusCounts={data.statusCounts || {}}
      error={data.error}
    />
  );
}
