'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildPropertyTitle } from '@/lib/format';
import { firstImageUrl } from '@/lib/media';
import PropertyImagePlaceholder from './PropertyImagePlaceholder';
import PropertyMedia from './PropertyMedia';
import PropertyEditForm from './PropertyEditForm';
import PropertyPhotoManager from './PropertyPhotoManager';

const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

function statusText(p, isPending) {
  if (isPending) return 'Under review';
  return { active: 'Live', sold: 'Sold', rented: 'Rented' }[p.status] || 'On hold';
}

// My Properties "Update": the listing's fixed details on top, the editable fields below,
// Save / Cancel pinned to the bottom. Fields scroll inside the popup on small screens.
export default function EditPropertyModal({ property: p, isPending, onClose, onSaved, onPhotosChange, onAuthExpired }) {
  const [mounted, setMounted] = useState(false);
  const [photos, setPhotos] = useState(() => (Array.isArray(p.photos) ? p.photos.filter(Boolean) : []));

  useEffect(() => {
    setMounted(true);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  if (!mounted) return null;

  const title = buildPropertyTitle(p);
  const photo = photos.length ? firstImageUrl(photos) || photos[0] : null;
  const location = [p.areaName, p.cityName].filter(Boolean).join(', ');
  const details = [
    ['Type', cap(p.propertyType)],
    ['For', p.transactionType === 'rent' ? 'Rent' : 'Sale'],
    ['Category', cap(p.category)],
    ['Location', location || '—'],
    ['Status', statusText(p, isPending)],
    ['Posted by', p.contactName || '—'],
  ];

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/50 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-property-title"
        className="w-full sm:max-w-2xl max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-dropdown animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pt-5 pb-4 border-b border-gray-100">
          <div className="relative w-20 h-16 shrink-0 rounded-lg overflow-hidden bg-gray-100">
            {photo ? (
              <PropertyMedia src={photo} alt={title} className="w-full h-full object-cover" />
            ) : (
              <PropertyImagePlaceholder category={p.category} propertyType={p.propertyType} seed={p.propertyId || title} />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h2 id="edit-property-title" className="text-base font-extrabold font-heading text-gray-900 line-clamp-2">{title}</h2>
            <p className="text-xs text-gray-500 mt-0.5">ID {p.propertyId}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 w-10 h-10 shrink-0 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 min-h-0 flex-1">
          <dl className="grid grid-cols-3 gap-x-3 gap-y-2 rounded-xl bg-gray-50 px-4 py-3 mb-4">
            {details.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-[10px] uppercase tracking-wide text-gray-400">{label}</dt>
                <dd title={value} className="text-[13px] font-medium text-gray-800 truncate">{value}</dd>
              </div>
            ))}
          </dl>
          {isPending && (
            <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 mb-4">
              This listing is under review. Your changes are saved and checked with it.
            </p>
          )}
          <div className="mb-5">
            <PropertyPhotoManager
              propertyId={p.propertyId}
              photos={photos}
              onChange={(next) => { setPhotos(next); onPhotosChange?.(); }}
              onAuthExpired={onAuthExpired}
            />
          </div>
          <PropertyEditForm
            property={p}
            isPending={isPending}
            onCancel={onClose}
            onSaved={onSaved}
            onAuthExpired={onAuthExpired}
            footerClassName="sticky bottom-0 -mx-5 -mb-4 mt-4 px-5 py-3 bg-white border-t border-gray-100"
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
