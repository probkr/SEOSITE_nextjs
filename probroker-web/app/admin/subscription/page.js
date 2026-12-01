import { adminFetchJson } from '@/lib/api';
import SubscriptionClient from '@/components/admin/SubscriptionClient';

export const dynamic = 'force-dynamic';

const EMPTY = { plans: [], features: [], pricing: [], promos: [], offers: [] };

export default async function SubscriptionPage({ searchParams }) {
  let data = EMPTY;
  let error = null;
  try {
    data = { ...EMPTY, ...(await adminFetchJson('/admin/subscription')) };
  } catch (e) {
    error = e.message;
  }
  return (
    <div>
      {error && <div className="bg-red-100 text-red-800 px-4 py-2.5 rounded-lg mb-4 text-sm">API error: {error}</div>}
      <SubscriptionClient data={data} initialTab={searchParams?.tab} />
    </div>
  );
}
