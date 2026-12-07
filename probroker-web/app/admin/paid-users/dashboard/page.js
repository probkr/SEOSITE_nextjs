import { adminFetchJson } from '@/lib/api';
import PaidDashboard from '@/components/admin/PaidDashboard';

export const dynamic = 'force-dynamic';

// GET /admin/paid-users/dashboard → subscriptionController.paidUsersDashboard
// (MongoDB "subscriptions", cities from "PaidUsers" unlocks → "properties", else "requirements").
const KEYS = ['from', 'to', 'range', 'plan', 'city'];

export default async function PaidDashboardPage({ searchParams }) {
  const query = Object.fromEntries(KEYS.map((k) => [k, searchParams[k] || '']));
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();
  let data;
  try {
    data = await adminFetchJson(`/admin/paid-users/dashboard?${qs}`);
  } catch (e) {
    data = { error: e.message };
  }
  return <PaidDashboard query={query} data={data} error={data.error} />;
}
