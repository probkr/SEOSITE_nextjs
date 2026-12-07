import { adminFetchJson } from '@/lib/api';
import OwnerReviewQueue from '@/components/admin/OwnerReviewQueue';

export const dynamic = 'force-dynamic';

export default async function OwnerListingsPage({ searchParams }) {
  const page = Math.max(1, Number(searchParams.page) || 1);
  let data;
  try {
    data = await adminFetchJson(`/admin/owner-listings?page=${page}&per_page=50`);
  } catch (e) {
    data = { error: e.message };
  }

  return (
    <OwnerReviewQueue
      listings={data.listings || []}
      total={data.total || 0}
      page={data.page || page}
      totalPages={data.totalPages || data.total_pages || 1}
      error={data.error}
    />
  );
}
