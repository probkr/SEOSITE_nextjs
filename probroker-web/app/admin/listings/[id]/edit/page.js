import { adminFetchJson } from '@/lib/api';
import PropertyEditForm from '@/components/admin/PropertyEditForm';

export const dynamic = 'force-dynamic';

// Stand-alone editor (direct link). /admin/listings opens the same form in a right-side panel.
// One request: the API returns the property plus only the dropdown options it needs.
export default async function PropertyEditPage({ params }) {
  const { id } = params;
  let data;
  try {
    data = await adminFetchJson(`/admin/listings/${encodeURIComponent(id)}/edit`);
  } catch (e) {
    return <div className="bg-red-100 text-red-800 px-4 py-3 rounded-lg">Failed to load property: {e.message}</div>;
  }
  const property = data.property || data;

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex gap-2">
        <a href="/admin/listings" className="border border-gray-200 rounded-md px-3 py-1.5 text-sm">← Back to Listings</a>
        <a href={`/property/${property.slug || property.propertyId}`} target="_blank" rel="noreferrer" className="border border-gray-200 rounded-md px-3 py-1.5 text-sm">View Live ↗</a>
      </div>
      <PropertyEditForm
        property={property}
        cities={data.cities || []}
        areas={data.areas || []}
        societies={data.societies || []}
        footerClassName="sticky bottom-0 py-3 bg-gray-50"
      />
    </div>
  );
}
