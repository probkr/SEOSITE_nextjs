import Link from 'next/link';
import { fmtPrice, buildPropertyTitle } from '@/lib/format';
import { firstImageUrl } from '@/lib/media';
import PropertyImagePlaceholder from './PropertyImagePlaceholder';
import PropertyMedia from './PropertyMedia';

// My Properties card: the same look as the site's grid PropertyCard (photo, price, title, place,
// facts), but with the owner's actions (Update / View) in place of Contact and save/share.

const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

function listingStatus(p, isPending) {
  if (isPending) return { text: 'Under review', cls: 'bg-amber-500 text-white' };
  if (p.status === 'active') return { text: 'Live', cls: 'bg-green-600 text-white' };
  if (p.status === 'sold') return { text: 'Sold', cls: 'bg-gray-700 text-white' };
  if (p.status === 'rented') return { text: 'Rented', cls: 'bg-gray-700 text-white' };
  return { text: 'On hold', cls: 'bg-gray-500 text-white' };
}

function postedOn(p) {
  const raw = p.listedDate || p.submittedAt || p.createdAt;
  const value = raw && typeof raw === 'object' ? raw.$date : raw;
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime())
    ? `Posted ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
    : '';
}

function Fact({ label, value }) {
  return (
    <div className="flex flex-col leading-tight min-w-0">
      <span className="text-[10px] uppercase tracking-wide text-gray-400">{label}</span>
      <span title={value} className="text-[13px] text-gray-800 truncate">{value}</span>
    </div>
  );
}

export default function OwnerPropertyCard({ p, isPending = false, onUpdate }) {
  const title = buildPropertyTitle(p);
  const photos = Array.isArray(p.photos) ? p.photos.filter(Boolean) : [];
  const photo = photos.length ? firstImageUrl(photos) || photos[0] : null;
  const isRent = p.transactionType === 'rent';
  const status = listingStatus(p, isPending);
  const place = [p.premiseName, [p.areaName, p.cityName].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  const isLive = !isPending && p.status === 'active' && p.slug;
  const posted = postedOn(p);

  const facts = [
    p.sqft ? { label: 'Area', value: `${p.sqft} sqft` } : null,
    p.furnishing ? { label: 'Furnishing', value: cap(p.furnishing.replace(/-/g, ' ')) } : null,
    p.floorNumber !== null && p.floorNumber !== undefined && p.floorNumber !== ''
      ? { label: 'Floor', value: p.totalFloors ? `${p.floorNumber} of ${p.totalFloors}` : String(p.floorNumber) }
      : null,
  ].filter(Boolean).slice(0, 3);

  return (
    <div className="card overflow-hidden flex flex-col h-full">
      <div className="relative w-full aspect-[5/3] overflow-hidden bg-gray-100">
        <div className="absolute inset-0">
          {photo ? (
            <PropertyMedia src={photo} alt={title} className="w-full h-full object-cover" lazy />
          ) : (
            <PropertyImagePlaceholder category={p.category} propertyType={p.propertyType} seed={p.propertyId || title} />
          )}
        </div>
        <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1.5">
          <span className={`badge shadow-card !text-[11px] !px-2 !py-0.5 ${status.cls}`}>{status.text}</span>
          <span className={`badge shadow-card !text-[11px] !px-2 !py-0.5 ${isRent ? 'bg-emerald-600 text-white' : 'bg-primary text-white'}`}>
            {isRent ? 'For Rent' : 'For Sale'}
          </span>
        </div>
        {p.bhk ? (
          <span className="badge absolute top-2 right-2 bg-white/95 text-gray-800 shadow-card !text-[11px] !px-2 !py-0.5">{parseInt(p.bhk, 10)} BHK</span>
        ) : null}
        {photos.length > 1 && (
          <span className="badge absolute bottom-2 right-2 bg-black/65 text-white !text-[11px]">{photos.length} photos</span>
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col gap-2">
        <div className="text-lg font-bold text-gray-900 font-heading leading-tight">
          {fmtPrice(p.price) || 'Price not set'}
          {isRent && p.price ? <span className="text-sm font-medium text-gray-500">/month</span> : null}
        </div>
        <div className="min-w-0">
          <h3 className="text-[15px] font-bold text-gray-900 line-clamp-2">{title}</h3>
          {place && <div className="mt-0.5 text-[13px] text-gray-500 truncate">{place}</div>}
        </div>

        {facts.length > 0 && (
          <div className="grid grid-cols-3 gap-3 py-2 border-y border-gray-100">
            {facts.map((f) => <Fact key={f.label} {...f} />)}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-[12px] text-gray-500">
          <span className="truncate">ID: <span className="font-medium text-gray-700">{p.propertyId}</span></span>
          {posted && <span className="shrink-0">{posted}</span>}
        </div>

        {isPending && (
          <p className="text-[12px] text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
            Our team is checking this listing. It goes live once approved.
          </p>
        )}

        <div className="mt-auto pt-1 flex gap-2">
          <button type="button" onClick={() => onUpdate?.(p, isPending)} className="btn-primary flex-1 !py-2 !text-sm justify-center">
            Update
          </button>
          {isLive && (
            <Link href={`/property/${p.slug}/`} className="btn-outline flex-1 !py-2 !text-sm justify-center">
              View
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
