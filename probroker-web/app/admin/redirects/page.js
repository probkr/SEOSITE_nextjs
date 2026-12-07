import { adminFetchJson } from '@/lib/api';
import RedirectsBoard from '@/components/admin/RedirectsBoard';

export const dynamic = 'force-dynamic';

// GET /admin/redirects → adminController.listRedirects → MongoDB collection "redirects".
export default async function RedirectsPage() {
  let data;
  try {
    data = await adminFetchJson('/admin/redirects');
  } catch (e) {
    data = { error: e.message };
  }
  const redirects = Array.isArray(data) ? data : data.redirects || [];
  return <RedirectsBoard redirects={redirects} error={data.error} />;
}
