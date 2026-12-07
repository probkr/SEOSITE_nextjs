import { adminFetchJson } from '@/lib/api';
import SocietyEditForm from '@/components/admin/SocietyEditForm';

export const dynamic = 'force-dynamic';

export default async function SocietyEditPage({ params }) {
  let data;
  try {
    // One request: the society plus every active area (with its city name) for the Area dropdown.
    // (The old second call, /admin/areas?all=1, only ever returned the first 20 areas.)
    data = await adminFetchJson(`/admin/societies/edit/${params.id}`);
  } catch (e) {
    return <div className="bg-red-100 text-red-800 px-4 py-3 rounded-lg">Failed to load society: {e.message}</div>;
  }
  const society = data.society || data;
  const areas = [...(data.areas || [])].sort((a, b) => `${a.cityName} ${a.name}`.localeCompare(`${b.cityName} ${b.name}`));
  return (
    <div>
      <div className="flex items-center gap-3 mb-5">
        <a href="/admin/societies" className="text-gray-500 text-sm">&larr; Back to Societies</a>
        <h2 className="text-lg font-bold text-gray-900">Edit: {society.name}</h2>
      </div>
      <SocietyEditForm society={society} areas={areas} />
    </div>
  );
}
