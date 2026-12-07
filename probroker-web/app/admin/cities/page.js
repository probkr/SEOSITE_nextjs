import { adminFetchJson } from '@/lib/api';
import CitiesBoard from '@/components/admin/CitiesBoard';

export const dynamic = 'force-dynamic';

export default async function CitiesPage({ searchParams }) {
  let data;
  try {
    data = await adminFetchJson('/admin/cities');
  } catch (e) {
    data = { error: e.message };
  }
  return <CitiesBoard cities={data.cities || []} error={data.error} initialAdd={searchParams.action === 'add'} />;
}
