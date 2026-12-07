import { adminFetchJson } from '@/lib/api';
import AreasSheet from '@/components/admin/AreasSheet';

export const dynamic = 'force-dynamic';

// Filters live in the URL so a view (e.g. "Ahmedabad, thinnest content first") can be bookmarked.
const KEYS = ['page', 'q', 'city', 'status', 'featured', 'sort', 'per_page', 'action'];

export default async function AreasPage({ searchParams }) {
  const query = Object.fromEntries(KEYS.map((k) => [k, searchParams[k] || '']));
  query.page = String(Math.max(1, Number(query.page) || 1));
  const qs = new URLSearchParams(Object.entries(query).filter(([k, v]) => v && k !== 'action')).toString();

  let data;
  try {
    data = await adminFetchJson(`/admin/areas?${qs}`);
  } catch (e) {
    data = { error: e.message };
  }

  return (
    <AreasSheet
      query={query}
      areas={data.areas || []}
      total={data.total || 0}
      page={data.page || Number(query.page)}
      perPage={data.perPage || 50}
      totalPages={data.totalPages || 1}
      cities={data.cities || []}
      cityCounts={data.cityCounts || {}}
      error={data.error}
    />
  );
}
