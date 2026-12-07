'use client';

import { useState } from 'react';
import { clientFetch, clientFetchJson } from '@/lib/api';

// Admin property editor. Used inside the right-side panel on /admin/listings (PropertyEditDrawer)
// and on the stand-alone /admin/listings/<id>/edit page. Area and society lists hold only the
// current city's areas and the current area's societies; they reload when city/area change.

const PROPERTY_TYPES = ['flat', 'villa', 'bungalow', 'tenement', 'penthouse', 'plot', 'office', 'shop', 'showroom', 'warehouse', 'godown'];
const FURNISHING = [
  ['unfurnished', 'Unfurnished'],
  ['kitchen-fix', 'Kitchen fixed'],
  ['semi-furnished', 'Semi furnished'],
  ['furnished', 'Furnished'],
  ['fully-furnished', 'Fully furnished'],
];
const STATUS_LABEL = { active: 'Active', pending: 'Under review', sold: 'Sold', rented: 'Rented' };
const INPUT ='w-full border border-gray-200 rounded-md px-2.5 py-2 text-sm bg-white focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none';
const LABEL = 'block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1';

const val = (v) => (v === null || v === undefined ? '' : v);

// Collapsible section ("dropdown"): closed sections show only their title and a one-line summary,
// so the form stays short. defaultOpen picks which ones start open.
function Section({ title, children, aside, summary, defaultOpen = true }) {
  return (
    <details open={defaultOpen} className="group bg-white rounded-xl border border-gray-200">
      <summary className="flex items-center gap-3 px-4 py-3 cursor-pointer select-none list-none [&::-webkit-details-marker]:hidden">
        <svg className="w-4 h-4 shrink-0 text-gray-400 transition-transform -rotate-90 group-open:rotate-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" /></svg>
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        {summary && <span className="min-w-0 flex-1 truncate text-xs text-gray-500 group-open:hidden">{summary}</span>}
        <span className="ml-auto">{aside}</span>
      </summary>
      <div className="px-4 pb-4 pt-3 border-t border-gray-100">{children}</div>
    </details>
  );
}

function Field({ label, children, className = '' }) {
  return (
    <div className={className}>
      <label className={LABEL}>{label}</label>
      {children}
    </div>
  );
}

export default function PropertyEditForm({ property, cities = [], areas: initialAreas = [], societies: initialSocieties = [], onSaved, footerClassName = '' }) {
  const [form, setForm] = useState({
    cityId: property.cityId || '',
    areaId: property.areaId || '',
    societyId: property.societyId || '',
    premiseName: property.premiseName || '',
    category: property.category || 'residential',
    propertyType: property.propertyType || 'flat',
    transactionType: property.transactionType || 'buy',
    bhk: property.bhk ?? 0,
    price: val(property.price),
    sqft: val(property.sqft),
    furnishing: property.furnishing || 'unfurnished',
    floorNumber: val(property.floorNumber),
    totalFloors: val(property.totalFloors),
    description: property.description || property.aiDescription || '',
    contactName: property.contactName || '',
    contactPhone: property.contactPhone || '',
    status: property.status || 'active',
    isApproved: property.isApproved !== false ? 'true' : 'false',
    isVerified: property.isVerified ? 'true' : 'false',
    custom_schema: property.custom_schema || '',
  });
  const [areas, setAreas] = useState(initialAreas);
  const [societies, setSocieties] = useState(initialSocieties);
  const [images, setImages] = useState(
    property.images && property.images.length
      ? property.images
      : (property.photos || []).filter(Boolean).map((url, i) => ({ url, alt_text: '', title: '', caption: '', order_index: i, is_primary: i === 0 })),
  );
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [schemaError, setSchemaError] = useState('');

  const setField = (name, value) => setForm((f) => ({ ...f, [name]: value }));

  async function loadOptions(cityId, areaId) {
    try {
      const qs = new URLSearchParams({ cityId: cityId || '', areaId: areaId || '' }).toString();
      const data = await clientFetchJson(`/admin/listing-options?${qs}`);
      setAreas(data.areas || []);
      setSocieties(data.societies || []);
    } catch {
      setMessage({ type: 'error', text: 'Could not load areas / societies for that city.' });
    }
  }

  function changeCity(cityId) {
    setForm((f) => ({ ...f, cityId, areaId: '', societyId: '' }));
    setSocieties([]);
    loadOptions(cityId, '');
  }

  function changeArea(areaId) {
    setForm((f) => ({ ...f, areaId, societyId: '' }));
    loadOptions(form.cityId, areaId);
  }

  async function handleImageFiles(files) {
    const list = Array.from(files);
    setUploading(true);
    let done = 0;
    for (const [i, file] of list.entries()) {
      setUploadStatus(`Uploading ${i + 1}/${list.length}…`);
      const fd = new FormData();
      fd.append('file', file);
      try {
        const res = await clientFetch(`/admin/listings/${property.propertyId}/upload-image`, { method: 'POST', body: fd });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.url) {
          setImages((imgs) => [...imgs, { url: data.url, alt_text: data.alt_text || '', title: '', caption: '', order_index: imgs.length, is_primary: imgs.length === 0 }]);
          done++;
        }
      } catch (e) {
        console.error('Upload error', e);
      }
    }
    setUploadStatus(done === list.length ? `${done} uploaded — click Save to keep them` : `${done}/${list.length} uploaded. Some failed, try again.`);
    setUploading(false);
  }

  const updateImage = (idx, patch) => setImages((imgs) => imgs.map((img, i) => (i === idx ? { ...img, ...patch } : img)));
  const setPrimary = (idx) => setImages((imgs) => imgs.map((img, i) => ({ ...img, is_primary: i === idx })));
  function moveImage(idx, dir) {
    setImages((imgs) => {
      const j = idx + dir;
      if (j < 0 || j >= imgs.length) return imgs;
      const next = [...imgs];
      [next[idx], next[j]] = [next[j], next[idx]];
      return next.map((img, i) => ({ ...img, order_index: i }));
    });
  }
  function removeImage(idx) {
    if (!confirm('Remove this image?')) return;
    setImages((imgs) => imgs.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage(null);
    if (form.custom_schema.trim()) {
      try {
        JSON.parse(form.custom_schema.trim());
        setSchemaError('');
      } catch (err) {
        setSchemaError('Invalid JSON: ' + err.message);
        return;
      }
    }
    if (!form.cityId || !form.areaId) {
      setMessage({ type: 'error', text: 'Choose a city and an area.' });
      return;
    }
    setSaving(true);
    try {
      await clientFetchJson(`/admin/listings/${property.propertyId}/edit`, {
        method: 'POST',
        body: {
          ...form,
          bhk: form.category === 'commercial' ? null : Number(form.bhk) || null,
          price: Number(form.price) || 0,
          sqft: Number(form.sqft) || 0,
          floorNumber: form.floorNumber === '' ? null : Number(form.floorNumber),
          totalFloors: form.totalFloors === '' ? null : Number(form.totalFloors),
          isApproved: form.isApproved === 'true',
          isVerified: form.isVerified === 'true',
          images,
        },
      });
      // (clientFetch already asks the site to drop its cached listing pages after /admin/listings writes.)
      setMessage({ type: 'success', text: 'Property saved.' });
      onSaved?.();
    } catch (err) {
      setMessage({ type: 'error', text: 'Save failed: ' + err.message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Section title="Location">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="City *">
            <select className={INPUT} value={form.cityId} onChange={(e) => changeCity(e.target.value)}>
              <option value="">Select city</option>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Area *">
            <select className={INPUT} value={form.areaId} onChange={(e) => changeArea(e.target.value)} disabled={!form.cityId}>
              <option value="">Select area</option>
              {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="Society">
            <select className={INPUT} value={form.societyId} onChange={(e) => setField('societyId', e.target.value)} disabled={!form.areaId}>
              <option value="">None</option>
              {societies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label="Premise / society name" className="sm:col-span-3">
            <input className={INPUT} value={form.premiseName} onChange={(e) => setField('premiseName', e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section title="Property details">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <Field label="Category *">
            <select className={INPUT} value={form.category} onChange={(e) => setField('category', e.target.value)}>
              <option value="residential">Residential</option>
              <option value="commercial">Commercial</option>
            </select>
          </Field>
          <Field label="Property type *">
            <select className={INPUT} value={form.propertyType} onChange={(e) => setField('propertyType', e.target.value)}>
              {!PROPERTY_TYPES.includes(form.propertyType) && <option value={form.propertyType}>{form.propertyType}</option>}
              {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
            </select>
          </Field>
          <Field label="Transaction *">
            <select className={INPUT} value={form.transactionType} onChange={(e) => setField('transactionType', e.target.value)}>
              <option value="buy">Sale</option>
              <option value="rent">Rent</option>
            </select>
          </Field>
          {form.category !== 'commercial' && (
            <Field label="BHK">
              <select className={INPUT} value={form.bhk || 0} onChange={(e) => setField('bhk', e.target.value)}>
                <option value="0">N/A</option>
                {[1, 2, 3, 4, 5, 6].map((b) => <option key={b} value={b}>{b} BHK</option>)}
              </select>
            </Field>
          )}
          <Field label={form.transactionType === 'rent' ? 'Rent / month (₹) *' : 'Price (₹) *'}>
            <input type="number" min="0" className={INPUT} value={form.price} onChange={(e) => setField('price', e.target.value)} required />
          </Field>
          <Field label="Area (sqft)">
            <input type="number" min="0" className={INPUT} value={form.sqft} onChange={(e) => setField('sqft', e.target.value)} />
          </Field>
          <Field label="Furnishing">
            <select className={INPUT} value={form.furnishing} onChange={(e) => setField('furnishing', e.target.value)}>
              {!FURNISHING.some(([v]) => v === form.furnishing) && <option value={form.furnishing}>{form.furnishing}</option>}
              {FURNISHING.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Floor">
            <input type="number" className={INPUT} value={form.floorNumber} onChange={(e) => setField('floorNumber', e.target.value)} />
          </Field>
          <Field label="Total floors">
            <input type="number" min="0" className={INPUT} value={form.totalFloors} onChange={(e) => setField('totalFloors', e.target.value)} />
          </Field>
          <Field label="Description" className="col-span-2 sm:col-span-3 lg:col-span-4">
            <textarea rows={4} className={INPUT} value={form.description} onChange={(e) => setField('description', e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section title="Owner / contact" defaultOpen={false} summary={[form.contactName, form.contactPhone].filter(Boolean).join(" · ") || "No contact"}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Contact name">
            <input className={INPUT} value={form.contactName} onChange={(e) => setField('contactName', e.target.value)} />
          </Field>
          <Field label="Contact phone">
            <input className={INPUT} inputMode="tel" value={form.contactPhone} onChange={(e) => setField('contactPhone', e.target.value)} />
          </Field>
        </div>
      </Section>

      <Section title="Status" defaultOpen={false} summary={`${STATUS_LABEL[form.status] || form.status} · ${form.isApproved === "true" ? "Approved" : "Not approved"} · ${form.isVerified === "true" ? "Verified" : "Not verified"}`}>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Status">
            <select className={INPUT} value={form.status} onChange={(e) => setField('status', e.target.value)}>
              <option value="active">Active (live)</option>
              <option value="pending">Under review</option>
              <option value="sold">Sold</option>
              <option value="rented">Rented</option>
            </select>
          </Field>
          <Field label="Approved">
            <select className={INPUT} value={form.isApproved} onChange={(e) => setField('isApproved', e.target.value)}>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </Field>
          <Field label="Verified badge">
            <select className={INPUT} value={form.isVerified} onChange={(e) => setField('isVerified', e.target.value)}>
              <option value="false">No</option>
              <option value="true">Yes</option>
            </select>
          </Field>
        </div>
      </Section>

      <Section title={`Images (${images.length})`} defaultOpen={false} summary={images.length ? `${images.length} photo${images.length > 1 ? "s" : ""}` : "No photos yet"} aside={uploading ? <span className="text-xs text-gray-500">{uploadStatus}</span> : null}>
        <label className="block border-2 border-dashed border-gray-200 rounded-lg p-5 text-center cursor-pointer hover:border-primary">
          <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={(e) => { if (e.target.files.length) handleImageFiles(e.target.files); e.target.value = ''; }} />
          <p className="text-sm"><strong>Click to upload</strong> images</p>
          <p className="text-[11px] text-gray-400 mt-0.5">JPG, PNG or WebP, up to 10 MB each</p>
        </label>
        {!uploading && uploadStatus && <p className="text-xs text-gray-500 mt-2">{uploadStatus}</p>}
        <div className="mt-3 space-y-2">
          {images.map((img, idx) => (
            <div key={`${img.url}-${idx}`} className="flex gap-3 p-2.5 bg-gray-50 rounded-lg border border-gray-200">
              <div className="w-24 h-20 shrink-0 rounded-md overflow-hidden bg-gray-200 relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt={img.alt_text || ''} className="w-full h-full object-cover" />
                {img.is_primary && <span className="absolute top-1 left-1 bg-amber-400 text-[10px] font-bold px-1.5 py-0.5 rounded">Cover</span>}
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <input placeholder="ALT text" value={img.alt_text || ''} onChange={(e) => updateImage(idx, { alt_text: e.target.value })} className="w-full border border-gray-200 rounded px-2 py-1 text-xs" />
                <input placeholder="Caption (optional)" value={img.caption || ''} onChange={(e) => updateImage(idx, { caption: e.target.value })} className="w-full border border-gray-200 rounded px-2 py-1 text-xs" />
                <div className="flex gap-1">
                  <button type="button" onClick={() => setPrimary(idx)} className="border border-gray-200 bg-white rounded px-2 py-0.5 text-xs">★ Cover</button>
                  <button type="button" onClick={() => moveImage(idx, -1)} className="border border-gray-200 bg-white rounded px-2 py-0.5 text-xs" aria-label="Move up">↑</button>
                  <button type="button" onClick={() => moveImage(idx, 1)} className="border border-gray-200 bg-white rounded px-2 py-0.5 text-xs" aria-label="Move down">↓</button>
                  <button type="button" onClick={() => removeImage(idx)} className="bg-red-500 text-white rounded px-2 py-0.5 text-xs" aria-label="Remove">✕</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <details className="bg-white rounded-xl border border-gray-200">
        <summary className="px-4 py-3 text-sm font-bold text-gray-900 cursor-pointer">Schema markup (JSON-LD)</summary>
        <div className="px-4 pb-4">
          <textarea
            className="w-full border border-gray-200 rounded-md px-2.5 py-2 text-xs font-mono min-h-[120px]"
            value={form.custom_schema}
            onChange={(e) => setField('custom_schema', e.target.value)}
            placeholder='{"@context":"https://schema.org","@type":"RealEstateListing",...}'
          />
          {schemaError && <div className="text-xs text-red-600 mt-1">{schemaError}</div>}
        </div>
      </details>

      <div className={footerClassName}>
        {message && (
          <div className={`px-3 py-2 rounded-lg mb-2 text-sm ${message.type === 'success' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`} role="status">
            {message.text}
          </div>
        )}
        <button type="submit" disabled={saving || uploading} className="w-full bg-teal-700 hover:bg-teal-800 text-white rounded-lg py-2.5 text-sm font-semibold disabled:opacity-60">
          {saving ? 'Saving…' : 'Save all changes'}
        </button>
      </div>
    </form>
  );
}
