'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';
import PropertyEditForm from './PropertyEditForm';
import { listingTitle } from './dashboardFormat';

// Centered "Edit property" popup for /admin/listings. Loads the property with only the dropdown
// options it needs (same request as the stand-alone edit page), then shows PropertyEditForm.
// Esc or the backdrop closes it.
export default function PropertyEditModal({ propertyId, onClose, onSaved }) {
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
    clientFetchJson(`/admin/listings/${encodeURIComponent(propertyId)}/edit`, { cache: 'no-store' })
      .then((data) => { if (alive) setState({ status: 'ready', data, error: '' }); })
      .catch((e) => { if (alive) setState({ status: 'error', data: null, error: e.message }); });
    return () => { alive = false; };
  }, [propertyId]);

  if (!mounted) return null;
  const p = state.data?.property;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6">
      <div className={`absolute inset-0 bg-slate-900/50 transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Edit property"
        className={`relative w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-slate-50 shadow-2xl transition-all duration-200 ${shown ? 'opacity-100 scale-100' : 'opacity-0 scale-95'}`}
      >
        <header className="flex items-center gap-3 px-5 py-3.5 bg-white border-b border-slate-200 rounded-t-2xl shrink-0">
          <span className="grid place-items-center w-9 h-9 rounded-lg bg-teal-50 text-teal-700 shrink-0">
            <AdminIcon name="page" className="w-[18px] h-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold text-slate-900 truncate">{p ? `Edit: ${listingTitle({ ...p })}` : 'Edit property'}</h2>
            <p className="text-xs text-slate-500 font-mono">{propertyId}</p>
          </div>
          {p && (
            <a href={`/property/${p.slug || p.propertyId}/`} target="_blank" rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 h-8 rounded-lg border border-slate-200 px-2.5 text-xs text-slate-700 hover:bg-slate-50">
              View live <AdminIcon name="external" className="w-3.5 h-3.5" />
            </a>
          )}
          <button type="button" onClick={onClose} aria-label="Close (Esc)" className="grid place-items-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100">
            <AdminIcon name="close" className="w-4 h-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 pt-4">
          {state.status === 'loading' && (
            <div className="space-y-3 pb-4" aria-hidden="true">
              {[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />)}
            </div>
          )}
          {state.status === 'error' && (
            <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">Could not load this property: {state.error}</div>
          )}
          {p && (
            <PropertyEditForm
              key={p.propertyId}
              property={p}
              cities={state.data.cities || []}
              areas={state.data.areas || []}
              societies={state.data.societies || []}
              onSaved={onSaved}
              footerClassName="sticky bottom-0 -mx-5 px-5 py-3 bg-white border-t border-slate-200 rounded-b-2xl"
            />
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
