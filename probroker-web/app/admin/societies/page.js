import { adminFetchJson } from '@/lib/api';
import SocietiesSheet from '@/components/admin/SocietiesSheet';

export const dynamic = 'force-dynamic';

// Filters live in the URL so a view can be bookmarked or shared.
const KEYS = ['page', 'q', 'city', 'area', 'type', 'status', 'featured', 'sort', 'per_page', 'action'];

export default async function SocietiesPage({ searchParams }) {
  const query = Object.fromEntries(KEYS.map((k) => [k, searchParams[k] || '']));
  query.page = String(Math.max(1, Number(query.page) || 1));
  const qs = new URLSearchParams(Object.entries(query).filter(([k, v]) => v && k !== 'action')).toString();

  let data;
  try {
    data = await adminFetchJson(`/admin/societies?${qs}`);
  } catch (e) {
    data = { error: e.message };
  }

  return (
    <SocietiesSheet
      query={query}
      societies={data.societies || []}
      total={data.total || 0}
      page={data.page || Number(query.page)}
      perPage={data.perPage || 50}
      totalPages={data.totalPages || 1}
      cities={data.cities || []}
      typeCounts={data.typeCounts || {}}
      error={data.error}
    />
  );
}
