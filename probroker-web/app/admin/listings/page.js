import { adminFetchJson } from '@/lib/api';
import ListingsSheet from '@/components/admin/ListingsSheet';

export const dynamic = 'force-dynamic';

// Filters live in the URL (GET), so a filtered view can be bookmarked or shared.
const KEYS = ['page', 'q', 'city', 'status', 'verified', 'date_from', 'date_to', 'sort', 'per_page', 'area', 'society'];

export default async function ListingsPage({ searchParams }) {
  const query = Object.fromEntries(KEYS.map((k) => [k, searchParams[k] || '']));
  query.page = String(Math.max(1, Number(query.page) || 1));
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();

  let data;
  try {
    data = await adminFetchJson(`/admin/listings?${qs}`);
  } catch (e) {
    data = { error: e.message };
  }

  return (
    <ListingsSheet
      query={query}
      listings={data.listings || []}
      total={data.total || 0}
      page={data.page || Number(query.page)}
      perPage={data.perPage || 20}
      totalPages={data.totalPages || data.total_pages || 1}
      cities={data.cities || []}
      statusCounts={data.statusCounts || {}}
      error={data.error}
    />
  );
}
