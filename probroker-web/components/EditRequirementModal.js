'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { clientFetchJson } from '@/lib/api';
import { CITIES } from '@/lib/config';

const INPUT = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all bg-white';
const PROPERTY_TYPES = [
  { value: '', label: 'Any' },
  { value: 'flat', label: 'Flat' },
  { value: 'bungalow', label: 'Bungalow' },
  { value: 'office', label: 'Office' },
  { value: 'shop', label: 'Shop' },
];
const HOMES = ['', 'flat', 'bungalow'];
const digitsOnly = (v) => v.replace(/[^\d]/g, '');
const str = (v) => (v ? String(v) : '');

function Field({ label, htmlFor, children, className = '' }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-gray-600 mb-1">{label}</label>
      {children}
    </div>
  );
}

// Edit one of the user's own requirements. Saved with the login session; the team's status is
// not editable here.
export default function EditRequirementModal({ requirement: r, onClose, onSaved, onAuthExpired }) {
  const [mounted, setMounted] = useState(false);
  const [form, setForm] = useState({
    type: r.type === 'rent' ? 'rent' : 'buy',
    property_type: r.property_type || '',
    bhk: str(r.bhk),
    budget_min: str(r.budget_min),
    budget_max: str(r.budget_max),
    city: r.city || '',
    area: r.area || '',
    notes: r.notes || '',
  });
  const [save, setSave] = useState({ status: 'idle', error: '' });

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

  const showBhk = HOMES.includes(form.property_type);
  const set = (key, value) => { setForm((f) => ({ ...f, [key]: value })); setSave({ status: 'idle', error: '' }); };

  async function handleSubmit(e) {
    e.preventDefault();
    if (form.budget_min && form.budget_max && Number(form.budget_min) > Number(form.budget_max)) {
      setSave({ status: 'error', error: 'Minimum budget is more than the maximum.' });
      return;
    }
    setSave({ status: 'saving', error: '' });
    try {
      await clientFetchJson(`/my-requirements/${encodeURIComponent(r.id)}/edit`, {
        method: 'POST',
        body: { ...form, bhk: showBhk ? form.bhk : '' },
      });
      setSave({ status: 'saved', error: '' });
      onSaved?.();
    } catch (err) {
      if (err.status === 401 && onAuthExpired) { onAuthExpired(); return; }
      setSave({ status: 'error', error: err.message || 'Something went wrong.' });
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/50 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-req-title"
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-dropdown animate-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-gray-100">
          <h2 id="edit-req-title" className="text-lg font-extrabold font-heading text-gray-900">Edit requirement</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 w-10 h-10 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="overflow-y-auto px-5 py-4 grid grid-cols-2 gap-3">
            <Field label="Looking to" htmlFor="er-type" className="col-span-2">
              <div id="er-type" className="grid grid-cols-2 gap-2">
                {['buy', 'rent'].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => set('type', t)}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${form.type === t ? 'border-primary bg-primary-50 text-primary' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
                  >
                    {t === 'buy' ? 'Buy' : 'Rent'}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Property type" htmlFor="er-ptype">
              <select id="er-ptype" className={INPUT} value={form.property_type} onChange={(e) => set('property_type', e.target.value)}>
                {PROPERTY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </Field>
            {showBhk ? (
              <Field label="BHK" htmlFor="er-bhk">
                <select id="er-bhk" className={INPUT} value={form.bhk} onChange={(e) => set('bhk', e.target.value)}>
                  <option value="">Any</option>
                  {['1', '2', '3', '4', '5'].map((b) => <option key={b} value={b}>{b === '5' ? '5+' : b} BHK</option>)}
                </select>
              </Field>
            ) : <div />}
            <Field label={form.type === 'rent' ? 'Min rent (₹)' : 'Min budget (₹)'} htmlFor="er-min">
              <input id="er-min" inputMode="numeric" className={INPUT} value={form.budget_min} onChange={(e) => set('budget_min', digitsOnly(e.target.value))} />
            </Field>
            <Field label={form.type === 'rent' ? 'Max rent (₹)' : 'Max budget (₹)'} htmlFor="er-max">
              <input id="er-max" inputMode="numeric" className={INPUT} value={form.budget_max} onChange={(e) => set('budget_max', digitsOnly(e.target.value))} />
            </Field>
            <Field label="City" htmlFor="er-city">
              <select id="er-city" className={INPUT} value={form.city} onChange={(e) => set('city', e.target.value)}>
                <option value="">Any city</option>
                {CITIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Area" htmlFor="er-area">
              <input id="er-area" placeholder="e.g. Bopal" className={INPUT} value={form.area} onChange={(e) => set('area', e.target.value)} maxLength={100} />
            </Field>
            <Field label="Other requirements" htmlFor="er-notes" className="col-span-2">
              <textarea id="er-notes" rows={3} className={INPUT} value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={1000} />
            </Field>
          </div>

          <div className="px-5 py-3 border-t border-gray-100">
            {save.status === 'saved' && <p className="text-green-700 text-sm font-medium mb-2">Changes saved.</p>}
            {save.status === 'error' && <p className="text-red-600 text-sm mb-2" role="alert">{save.error}</p>}
            <div className="flex gap-3">
              <button type="button" onClick={onClose} className="btn-outline flex-1 !py-2.5">Cancel</button>
              <button className="btn-primary flex-1 !py-2.5" disabled={save.status === 'saving'}>
                {save.status === 'saving' ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
