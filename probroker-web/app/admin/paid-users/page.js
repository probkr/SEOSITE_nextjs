import { adminFetchJson } from '@/lib/api';
import PaidUsersBoard from '@/components/admin/PaidUsersBoard';

export const dynamic = 'force-dynamic';

// GET /admin/paid-users → subscriptionController.paidUsers → MongoDB "subscriptions"
// (grouped per user), joined with "web_users". Filters live in the URL.
const KEYS = ['page', 'stage', 'q', 'plan', 'city', 'created_from', 'created_to', 'expires_from', 'expires_to', 'sort'];

export default async function PaidUsersPage({ searchParams }) {
  const query = Object.fromEntries(KEYS.map((k) => [k, searchParams[k] || '']));
  query.page = String(Math.max(1, Number(query.page) || 1));
  const qs = new URLSearchParams(Object.entries(query).filter(([, v]) => v)).toString();

  let data;
  try {
    data = await adminFetchJson(`/admin/paid-users?${qs}`);
  } catch (e) {
    data = { error: e.message };
  }
  return <PaidUsersBoard query={query} data={data} error={data.error} />;
}
