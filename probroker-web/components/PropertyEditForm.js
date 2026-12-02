'use client';
import { useState } from 'react';
import { clientFetchJson } from '@/lib/api';

// Owner's Update form, shared by the My Properties popup and the /edit-property page.
// Uses the login session (no OTP): the API only saves a listing whose phone matches the
// logged-in user, and only these fields.
const INPUT = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all bg-white';
const FURNISHING = [
  { value: 'unfurnished', label: 'Unfurnished' },
  { value: 'kitchen-fix', label: 'Kitchen fixed' },
  { value: 'semi-furnished', label: 'Semi-furnished' },
  { value: 'furnished', label: 'Furnished' },
  { value: 'fully-furnished', label: 'Fully furnished' },
];
const OWNER_STATUSES = ['active', 'sold', 'rented'];
const NO_FLOOR_TYPES = ['plot', 'land'];

const str = (v) => (v === null || v === undefined ? '' : String(v));
const digitsOnly = (v) => v.replace(/[^\d]/g, '');

function toForm(p) {
  return {
    price: str(p.price || ''),
    sqft: str(p.sqft || ''),
    bhk: str(p.bhk || ''),
    furnishing: p.furnishing || 'unfurnished',
    premiseName: p.premiseName || '',
    floorNumber: str(p.floorNumber),
    totalFloors: str(p.totalFloors),
    ageOfProperty: str(p.ageOfProperty),
    familyOrBachelors: p.familyOrBachelors || '',
    parking: Boolean(p.parking),
    nearby: p.nearby || '',
    description: p.description || '',
    status: p.status || 'active',
  };
}

function Field({ label, htmlFor, children, className = '' }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="block text-xs font-semibold text-gray-600 mb-1">{label}</label>
      {children}
    </div>
  );
}

// footerClassName lets the popup pin Save/Cancel to its bottom edge while the fields scroll.
export default function PropertyEditForm({ property: p, isPending = false, onSaved, onCancel, onAuthExpired, bodyClassName = '', footerClassName = '' }) {
  const [form, setForm] = useState(() => toForm(p));
  const [save, setSave] = useState({ status: 'idle', error: '' });

  const isResidential = p.category !== 'commercial';
  const hasFloors = !NO_FLOOR_TYPES.includes(p.propertyType);
  const isRent = p.transactionType === 'rent';
  const canSetStatus = !isPending && OWNER_STATUSES.includes(p.status);
  const doneStatus = isRent ? 'rented' : 'sold';
  const set = (key, value) => { setForm((f) => ({ ...f, [key]: value })); setSave({ status: 'idle', error: '' }); };

  async function handleSubmit(e) {
    e.preventDefault();
    setSave({ status: 'saving', error: '' });
    const body = { ...form };
    if (!canSetStatus) delete body.status;
    if (!isResidential) delete body.bhk;
    if (!isResidential || !isRent) delete body.familyOrBachelors;
    if (!hasFloors) { delete body.floorNumber; delete body.totalFloors; }
    try {
      await clientFetchJson(`/my-properties/${encodeURIComponent(p.propertyId)}/edit`, { method: 'POST', body });
      setSave({ status: 'saved', error: '' });
      onSaved?.();
    } catch (err) {
      if (err.status === 401 && onAuthExpired) { onAuthExpired(); return; }
      setSave({ status: 'error', error: err.status === 401 ? 'Your login has expired. Please log in again.' : (err.message || 'Something went wrong.') });
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
      <div className={`grid grid-cols-2 sm:grid-cols-3 gap-3 ${bodyClassName}`}>
        <Field label={isRent ? 'Rent / month (₹)' : 'Price (₹)'} htmlFor="ep-price">
          <input id="ep-price" inputMode="numeric" className={INPUT} value={form.price} onChange={(e) => set('price', digitsOnly(e.target.value))} />
        </Field>
        <Field label="Area (sqft)" htmlFor="ep-sqft">
          <input id="ep-sqft" inputMode="numeric" className={INPUT} value={form.sqft} onChange={(e) => set('sqft', digitsOnly(e.target.value))} />
        </Field>
        {isResidential && (
          <Field label="BHK" htmlFor="ep-bhk">
            <select id="ep-bhk" className={INPUT} value={form.bhk} onChange={(e) => set('bhk', e.target.value)}>
              <option value="">—</option>
              {[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n} BHK</option>)}
            </select>
          </Field>
        )}
        <Field label="Furnishing" htmlFor="ep-furnishing">
          <select id="ep-furnishing" className={INPUT} value={form.furnishing} onChange={(e) => set('furnishing', e.target.value)}>
            {FURNISHING.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </Field>
        {hasFloors && (
          <>
            <Field label="Floor no." htmlFor="ep-floor">
              <input id="ep-floor" inputMode="numeric" className={INPUT} value={form.floorNumber} onChange={(e) => set('floorNumber', e.target.value.replace(/[^\d-]/g, ''))} />
            </Field>
            <Field label="Total floors" htmlFor="ep-floors">
              <input id="ep-floors" inputMode="numeric" className={INPUT} value={form.totalFloors} onChange={(e) => set('totalFloors', digitsOnly(e.target.value))} />
            </Field>
          </>
        )}
        <Field label="Age (years)" htmlFor="ep-age">
          <input id="ep-age" inputMode="numeric" className={INPUT} value={form.ageOfProperty} onChange={(e) => set('ageOfProperty', digitsOnly(e.target.value))} />
        </Field>
        {isResidential && isRent && (
          <Field label="Tenants" htmlFor="ep-tenants">
            <select id="ep-tenants" className={INPUT} value={form.familyOrBachelors} onChange={(e) => set('familyOrBachelors', e.target.value)}>
              <option value="">Any</option>
              <option value="family">Family</option>
              <option value="bachelors">Bachelors</option>
              <option value="both">Both</option>
            </select>
          </Field>
        )}
        {canSetStatus && (
          <Field label="Status" htmlFor="ep-status">
            <select id="ep-status" className={INPUT} value={form.status} onChange={(e) => set('status', e.target.value)}>
              <option value="active">Live</option>
              <option value={doneStatus}>{isRent ? 'Rented out' : 'Sold'}</option>
              {form.status !== 'active' && form.status !== doneStatus && <option value={form.status}>{form.status}</option>}
            </select>
          </Field>
        )}
        <Field label="Parking" htmlFor="ep-parking">
          <label className={`${INPUT} flex items-center gap-2 cursor-pointer`}>
            <input id="ep-parking" type="checkbox" className="w-4 h-4 accent-primary" checked={form.parking} onChange={(e) => set('parking', e.target.checked)} />
            Available
          </label>
        </Field>
        <Field label="Society / building name" htmlFor="ep-premise" className="col-span-2 sm:col-span-3">
          <input id="ep-premise" className={INPUT} value={form.premiseName} onChange={(e) => set('premiseName', e.target.value)} maxLength={200} />
        </Field>
        <Field label="Nearby landmarks" htmlFor="ep-nearby" className="col-span-2 sm:col-span-3">
          <input id="ep-nearby" className={INPUT} value={form.nearby} onChange={(e) => set('nearby', e.target.value)} maxLength={300} />
        </Field>
        <Field label="Description" htmlFor="ep-desc" className="col-span-2 sm:col-span-3">
          <textarea id="ep-desc" rows={3} className={INPUT} value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={3000} />
        </Field>
      </div>

      <div className={footerClassName}>
        {save.status === 'saved' && <p className="text-green-700 text-sm font-medium mb-2">Changes saved.</p>}
        {save.status === 'error' && <p className="text-red-600 text-sm mb-2" role="alert">{save.error}</p>}
        <div className="flex gap-3">
          {onCancel && (
            <button type="button" onClick={onCancel} className="btn-outline flex-1 !py-2.5">Cancel</button>
          )}
          <button className="btn-primary flex-1 !py-2.5" disabled={save.status === 'saving'}>
            {save.status === 'saving' ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </div>
    </form>
  );
}
