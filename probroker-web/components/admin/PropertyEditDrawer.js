'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { clientFetchJson } from '@/lib/api';
import { formatPrice, formatDate } from '@/lib/format';
import Badge from '@/components/admin/Badge';
import PropertyEditForm from '@/components/admin/PropertyEditForm';

// /admin/listings "Edit": a panel that slides in from the right with every detail of the listing
// on top and the editor below, so the table stays where it was.

const STATUS_BADGE = { active: 'green', pending: 'yellow', sold: 'gray', rented: 'gray' };
const SOURCE_BADGE = { import: 'blue', owner: 'yellow', probroker: 'purple' };
const cap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '');

function titleOf(p) {
  const what = [p.bhk ? `${p.bhk} BHK` : '', cap(p.propertyType)].filter(Boolean).join(' ');
  const where = [p.premiseName, p.areaName, p.cityName].filter(Boolean).join(', ');
  return `${what} for ${p.transactionType === 'rent' ? 'Rent' : 'Sale'}${where ? ` in ${where}` : ''}`;
}

function Fact({ label, value }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">{label}</div>
      <div title={String(value)} className="text-[13px] font-semibold text-gray-800 truncate">{value || '—'}</div>
    </div>
  );
}

function digits10(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : '';
}

export default function PropertyEditDrawer({ propertyId, onClose, onSaved }) {
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  const [shown, setShown] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const t = requestAnimationFrame(() => setShown(true));
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(t);
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', data: null, error: '' });
    clientFetchJson(`/admin/listings/${encodeURIComponent(propertyId)}/edit`, { cache: 'no-store' })
      .then((data) => { if (alive) setState({ status: 'ready', data, error: '' }); })
      .catch((e) => { if (alive) setState({ status: 'error', data: null, error: e.message }); });
    return () => { alive = false; };
  }, [propertyId]);

  if (!mounted) return null;

  const p = state.data?.property;
  const phone = p ? digits10(p.contactPhone) : '';
  const cover = p ? (p.photos || []).find(Boolean) : null;

  return createPortal(
    <div className="fixed inset-0 z-[120]">
      <div className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Edit property"
        className={`absolute inset-y-0 right-0 w-full sm:max-w-xl lg:max-w-2xl bg-gray-50 shadow-2xl flex flex-col transition-transform duration-300 ease-out ${shown ? 'translate-x-0' : 'translate-x-full'}`}
      >
        <header className="flex items-start gap-3 px-5 py-4 bg-white border-b border-gray-200">
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-semibold text-gray-400">{propertyId}</div>
            <h2 className="text-base font-bold text-gray-900 leading-snug line-clamp-2">{p ? titleOf(p) : 'Loading property…'}</h2>
            {p && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                <Badge color={STATUS_BADGE[p.status] || 'gray'}>{p.status}</Badge>
                <Badge color={SOURCE_BADGE[p.source] || 'purple'}>{p.source || 'probroker'}</Badge>
                {p.isVerified && <Badge color="green">verified</Badge>}
                {p.isApproved === false && <Badge color="red">not approved</Badge>}
              </div>
            )}
          </div>
          {p && (
            <a href={`/property/${p.slug || p.propertyId}/`} target="_blank" rel="noreferrer" className="shrink-0 border border-gray-200 rounded-md px-2.5 py-1.5 text-xs font-semibold hover:bg-gray-50">
              View live ↗
            </a>
          )}
          <button type="button" onClick={onClose} aria-label="Close" className="shrink-0 -mr-1 w-9 h-9 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {state.status === 'loading' && (
            <div className="space-y-3" aria-hidden="true">
              {[0, 1, 2].map((i) => <div key={i} className="h-32 rounded-xl bg-white border border-gray-200 animate-pulse" />)}
            </div>
          )}
          {state.status === 'error' && (
            <div className="bg-red-50 text-red-800 rounded-lg px-4 py-3 text-sm">Could not load this property: {state.error}</div>
          )}

          {p && (
            <>
              {/* Overview */}
              <section className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="flex gap-4 p-4">
                  <div className="w-28 h-24 shrink-0 rounded-lg overflow-hidden bg-gray-100">
                    {cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] text-gray-400">No photo</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xl font-extrabold text-gray-900">
                      {formatPrice(p.price)}{p.transactionType === 'rent' && <span className="text-xs font-medium text-gray-500">/month</span>}
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5">{[p.areaName, p.cityName].filter(Boolean).join(', ')}</div>
                    <div className="text-xs text-gray-400 mt-0.5">{(p.photos || []).filter(Boolean).length} photos · {p.views || 0} views</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-x-4 gap-y-3 px-4 pb-4">
                  <Fact label="Category" value={cap(p.category)} />
                  <Fact label="Type" value={cap(p.propertyType)} />
                  <Fact label="BHK" value={p.bhk ? `${p.bhk} BHK` : ''} />
                  <Fact label="Area" value={p.sqft ? `${p.sqft} sqft` : ''} />
                  <Fact label="Furnishing" value={cap(String(p.furnishing || '').replace(/-/g, ' '))} />
                  <Fact label="Floor" value={p.floorNumber !== null && p.floorNumber !== undefined ? `${p.floorNumber}${p.totalFloors ? ` of ${p.totalFloors}` : ''}` : ''} />
                  <Fact label="Listed" value={formatDate(p.listedDate || p.createdAt)} />
                  <Fact label="Created" value={formatDate(p.createdAt)} />
                  <Fact label="Updated" value={formatDate(p.updatedAt)} />
                </div>
              </section>

              {/* Who posted it */}
              <section className="bg-white rounded-xl border border-gray-200 p-4">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-full bg-primary-50 text-primary font-bold flex items-center justify-center shrink-0">
                    {(p.contactName || '?').trim().charAt(0).toUpperCase()}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-gray-900 truncate">{p.contactName || 'No name'}</div>
                    <div className="text-xs text-gray-500">
                      {p.contactPhone ? `+91 ${phone || p.contactPhone}` : 'No phone'} · {cap(p.listingType) || 'Owner'}
                    </div>
                  </div>
                  {phone && (
                    <div className="flex gap-1.5 shrink-0">
                      <a href={`tel:+91${phone}`} className="border border-gray-200 rounded-md px-2.5 py-1.5 text-xs font-semibold hover:bg-gray-50">Call</a>
                      <a href={`https://wa.me/91${phone}`} target="_blank" rel="noreferrer" className="border border-green-200 text-green-700 rounded-md px-2.5 py-1.5 text-xs font-semibold hover:bg-green-50">WhatsApp</a>
                    </div>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-x-4 gap-y-3 mt-3 pt-3 border-t border-gray-100">
                  <Fact label="Posted by" value={cap(p.listingType) || 'Owner'} />
                  <Fact label="Source" value={cap(p.source) || 'Probroker'} />
                  <Fact label="Approved" value={p.isApproved === false ? 'No' : 'Yes'} />
                </div>
              </section>

              <PropertyEditForm
                key={p.propertyId}
                property={p}
                cities={state.data.cities || []}
                areas={state.data.areas || []}
                societies={state.data.societies || []}
                onSaved={onSaved}
                footerClassName="sticky bottom-0 -mx-5 -mb-4 px-5 py-3 bg-white border-t border-gray-200"
              />
            </>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
