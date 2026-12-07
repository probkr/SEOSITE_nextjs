import { adminFetchJson } from '@/lib/api';
import PagesBoard from '@/components/admin/PagesBoard';

export const dynamic = 'force-dynamic';

// GET /admin/pages → adminController.listPages → MongoDB collection "site_pages".
export default async function PagesListPage() {
  let data;
  try {
    data = await adminFetchJson('/admin/pages');
  } catch (e) {
    data = { error: e.message };
  }
  const pages = Array.isArray(data) ? data : data.pages || [];
  return <PagesBoard pages={pages} error={data.error} />;
}
