'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';
import useElementWidth from './useElementWidth';
import { timeAgo } from './dashboardFormat';
import {
  CONTROL, INPUT, LABEL, nf, cap, makeHref, Tabs, SearchBox, SheetFooter, Pill, SeoMeter, SeoChecklist,
  PanelSection, Stat, SidePanel, Modal, useToast, useRowKeys,
} from './sheetKit';

// /admin/societies: type tabs, filters in the URL (city → area cascade), a sheet whose columns
// follow its own width, and a right panel with photos, project facts, SEO checklist and actions.

const rowId = (id) => `soc-${id}`;
const TYPES = [['', 'All'], ['residential', 'Residential'], ['commercial', 'Commercial'], ['mixed', 'Mixed use']];
const TYPE_TONE = { residential: 'teal', commercial: 'violet', mixed: 'blue' };
const imgUrl = (img) => (typeof img === 'string' ? img : img?.url || '');

// Areas of one city, for the filter and the Add form. Cached per city for the session.
const areaCache = {};
function useAreaOptions(city) {
  const [areas, setAreas] = useState(areaCache[city || '*'] || []);
  useEffect(() => {
    const key = city || '*';
    if (areaCache[key]) { setAreas(areaCache[key]); return undefined; }
    let live = true;
    clientFetchJson(`/admin/areas?options=1${city ? `&city=${encodeURIComponent(city)}` : ''}`)
      .then((r) => { areaCache[key] = r.areas || []; if (live) setAreas(areaCache[key]); })
      .catch(() => {});
    return () => { live = false; };
  }, [city]);
  return areas;
}

export default function SocietiesSheet({ query, societies, total, page, perPage, totalPages, cities, typeCounts, error }) {
  const router = useRouter();
  const formRef = useRef(null);
  const [openId, setOpenId] = useState(null);
  const [patches, setPatches] = useState({});
  const [adding, setAdding] = useState(query.action === 'add');
  const [busy, setBusy] = useState(false);
  const [toastNode, toast] = useToast();
  const [cardRef, W] = useElementWidth();
  const areaOptions = useAreaOptions(query.city);

  const href = useMemo(() => makeHref('/admin/societies', query), [query]);
  const rows = useMemo(() => societies.map((s) => ({ ...s, ...(patches[s.id] || {}) })), [societies, patches]);
  const index = rows.findIndex((r) => r.id === openId);
  const open = index >= 0 ? rows[index] : null;
  const cols = { area: W >= 520, city: W >= 700 && !query.city, type: W >= 800 && !query.type, builder: W >= 940, seo: W >= 1080 };

  const close = useCallback(() => setOpenId(null), []);
  useRowKeys({ enabled: !adding, rows, index, onSelect: setOpenId, onClose: close, rowId });

  async function act(soc, path, body, patch, done) {
    const prev = { ...soc };
    if (patch) setPatches((m) => ({ ...m, [soc.id]: { ...m[soc.id], ...patch } }));
    setBusy(true);
    try {
      const res = await clientFetchJson(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
      toast(res?.message || done);
      router.refresh();
      return res;
    } catch (e) {
      if (patch) setPatches((m) => ({ ...m, [soc.id]: { ...m[soc.id], ...Object.fromEntries(Object.keys(patch).map((k) => [k, prev[k]])) } }));
      toast(e.message || 'Something went wrong', true);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const togglePin = (s) => act(s, `/admin/societies/toggle-featured/${s.id}`, null, { is_featured: !s.is_featured }, s.is_featured ? `${s.name} unpinned` : `${s.name} pinned as featured`);
  const setActive = (s, active) => act(s, `/admin/societies/set-active/${s.id}`, { active }, { isActive: active }, `${s.name} ${active ? 'activated' : 'deactivated'}`);
  async function remove(s) {
    if (!window.confirm(`Delete "${s.name}"?\n\nSocieties with listings are deactivated instead.`)) return;
    const res = await act(s, `/admin/societies/delete/${s.id}`, null, null, `${s.name} deleted`);
    if (res && !/inactive/i.test(res.message || '')) setOpenId(null);
  }

  function closeAdd() {
    setAdding(false);
    if (query.action) router.replace(href({ action: '', page: String(page) }));
  }

  const tabs = TYPES.map(([value, label]) => ({ value, label, count: value ? typeCounts[value] || 0 : typeCounts.all || 0 }))
    .filter((t) => !t.value || t.count > 0 || query.type === t.value);
  const hasFilters = query.q || query.city || query.area || query.status || query.featured;
  const clear = href({ q: '', city: '', area: '', status: '', featured: '' });
  const submit = () => formRef.current?.requestSubmit();
  const th = 'sticky top-0 z-10 bg-slate-50 border-b border-slate-200 px-2.5 py-1.5 text-left text-[12px] font-medium text-slate-500 whitespace-nowrap';
  const td = 'px-2.5 py-[6px] border-b border-slate-100 whitespace-nowrap';

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load societies: {error}</div>}

      <div className="flex gap-4 items-start">
        <div ref={cardRef} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <Tabs tabs={tabs} active={query.type} href={(v) => href({ type: v })}
            right={(
              <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 h-8 rounded-lg bg-teal-700 px-3 text-[13px] font-medium text-white hover:bg-teal-800 whitespace-nowrap">
                <AdminIcon name="plus" className="w-4 h-4" /> Add society
              </button>
            )} />

          <form ref={formRef} method="get" action="/admin/societies" className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-2.5 py-2">
            {query.type && <input type="hidden" name="type" value={query.type} />}
            {query.per_page && <input type="hidden" name="per_page" value={query.per_page} />}
            <SearchBox defaultValue={query.q} placeholder="Search name, builder or RERA…" />
            <select name="city" defaultValue={query.city}
              onChange={(e) => { const a = formRef.current.elements.area; if (a) a.value = ''; e.target.form.requestSubmit(); }}
              className={CONTROL} aria-label="City">
              <option value="">All cities</option>
              {cities.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
            </select>
            <select name="area" defaultValue={query.area} key={`${query.city}-${areaOptions.length}`} onChange={submit} className={`${CONTROL} max-w-[180px]`} aria-label="Area">
              <option value="">{query.city ? 'All areas' : 'Any area'}</option>
              {areaOptions.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <select name="status" defaultValue={query.status} onChange={submit} className={CONTROL} aria-label="Status">
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <select name="featured" defaultValue={query.featured} onChange={submit} className={CONTROL} aria-label="Featured">
              <option value="">All</option>
              <option value="true">Featured only</option>
            </select>
            <select name="sort" defaultValue={query.sort || 'name'} onChange={submit} className={CONTROL} aria-label="Sort">
              <option value="name">Name A–Z</option>
              <option value="newest">Newest first</option>
              <option value="updated">Recently updated</option>
            </select>
            {hasFilters && <a href={clear} className="text-[13px] text-slate-500 hover:text-slate-800 px-1">Clear</a>}
          </form>

          <div className="overflow-auto h-[calc(100vh-262px)] min-h-[360px]">
            {rows.length === 0 ? (
              <div className="grid place-items-center h-full text-center p-8">
                <div>
                  <AdminIcon name="society" className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="mt-2 text-sm text-slate-600">No societies match these filters.</p>
                  {hasFilters && <a href={clear} className="mt-1 inline-block text-[13px] text-teal-700 hover:underline">Clear filters</a>}
                </div>
              </div>
            ) : (
              <table className="w-full text-[13px] border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th className={th}>Society</th>
                    {cols.area && <th className={th}>Area</th>}
                    {cols.city && <th className={th}>City</th>}
                    {cols.type && <th className={th}>Type</th>}
                    <th className={`${th} text-right`}>Listings</th>
                    {cols.builder && <th className={th}>Builder</th>}
                    {cols.seo && <th className={th}>Content</th>}
                    <th className={th}>Status</th>
                    <th className={`${th} w-10`}><span className="sr-only">Featured</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => {
                    const on = s.id === openId;
                    const thumb = imgUrl(s.images?.[0]);
                    return (
                      <tr key={s.id} id={rowId(s.id)} onClick={() => setOpenId(on ? null : s.id)} aria-selected={on}
                        className={`cursor-pointer ${on ? 'bg-teal-50/70' : 'hover:bg-slate-50'} ${s.isActive === false ? 'text-slate-400' : 'text-slate-700'}`}>
                        <td className={`${td} max-w-[320px]`}>
                          <div className="flex items-center gap-2.5 min-w-0">
                            {thumb
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <img src={thumb} alt="" loading="lazy" className="w-8 h-8 rounded-md object-cover bg-slate-100 shrink-0" />
                              : <span className="grid place-items-center w-8 h-8 rounded-md bg-slate-100 text-slate-400 shrink-0"><AdminIcon name="society" className="w-4 h-4" /></span>}
                            <div className="min-w-0">
                              <div className={`truncate font-medium ${s.isActive === false ? 'text-slate-500' : 'text-slate-900'}`}>{s.name}</div>
                              {!cols.area && <div className="truncate text-[11px] text-slate-500">{[s.areaName, s.cityName].filter(Boolean).join(', ')}</div>}
                              {cols.area && s.imageCount > 0 && <div className="text-[11px] text-slate-400">{s.imageCount} photo{s.imageCount > 1 ? 's' : ''}</div>}
                            </div>
                          </div>
                        </td>
                        {cols.area && <td className={`${td} max-w-[180px] truncate`}>{s.areaName || <span className="text-slate-300">—</span>}</td>}
                        {cols.city && <td className={td}>{s.cityName || <span className="text-slate-300">—</span>}</td>}
                        {cols.type && <td className={td}><Pill tone={TYPE_TONE[s.project_type]}>{cap(s.project_type)}</Pill></td>}
                        <td className={`${td} text-right tabular-nums`}>
                          {s.activePropertyCount ? nf(s.activePropertyCount) : <span className="text-slate-300">0</span>}
                          {s.propertyCount > s.activePropertyCount && <span className="text-[11px] text-slate-400"> / {nf(s.propertyCount)}</span>}
                        </td>
                        {cols.builder && <td className={`${td} max-w-[180px] truncate`}>{s.builderName || <span className="text-slate-300">—</span>}</td>}
                        {cols.seo && <td className={td}><SeoMeter score={s.seoScore} max={6} /></td>}
                        <td className={td}>{s.isActive === false ? <Pill>Inactive</Pill> : <Pill tone="green">Active</Pill>}</td>
                        <td className={`${td} text-center`}>
                          <button type="button" onClick={(e) => { e.stopPropagation(); togglePin(s); }} disabled={busy}
                            aria-label={s.is_featured ? `Unpin ${s.name}` : `Pin ${s.name} as featured`} title={s.is_featured ? 'Featured: click to unpin' : 'Pin as featured'}
                            className={`grid place-items-center w-7 h-7 rounded-md ${s.is_featured ? 'text-amber-500 hover:bg-amber-50' : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100'}`}>
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill={s.is_featured ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path strokeLinejoin="round" d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z" /></svg>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <SheetFooter page={page} perPage={perPage} total={total} totalPages={totalPages}
            href={(n) => href({ page: String(n) })} onPerPage={(n) => router.push(href({ per_page: n === '50' ? '' : n }))} />
        </div>

        {open && (
          <SocietyPanel soc={open} position={`${nf((page - 1) * perPage + index + 1)} of ${nf(total)}`} busy={busy}
            onClose={close} onPrev={index > 0 ? () => setOpenId(rows[index - 1].id) : null}
            onNext={index < rows.length - 1 ? () => setOpenId(rows[index + 1].id) : null}
            onPin={() => togglePin(open)} onActive={(v) => setActive(open, v)} onDelete={() => remove(open)} />
        )}
      </div>

      {adding && (
        <AddSocietyModal cities={cities} defaultCity={query.city || cities[0]?.slug || ''} defaultArea={query.area}
          defaultType={query.type || 'residential'} onClose={closeAdd}
          onDone={(name) => { closeAdd(); toast(`${name} added`); router.refresh(); }} />
      )}
      {toastNode}
    </div>
  );
}

function Fact({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className={`text-[13px] truncate ${value ? 'text-slate-800' : 'text-slate-300'}`} title={value || ''}>{value || '—'}</dd>
    </div>
  );
}

function SocietyPanel({ soc: s, position, busy, onClose, onPrev, onNext, onPin, onActive, onDelete }) {
  const [photo, setPhoto] = useState(0);
  useEffect(() => setPhoto(0), [s.id]);
  const inactive = s.isActive === false;
  const live = s.slug ? `/society/${s.slug}/` : null;
  const images = (s.images || []).map(imgUrl).filter(Boolean);
  const checklist = [
    ['Description', s.seo?.description], ['Overview', s.seo?.overview], ['Location advantages', s.seo?.location],
    ['Meta title', s.seo?.metaTitle], ['Meta description', s.seo?.metaDescription], [`FAQs${s.faqCount ? ` (${s.faqCount})` : ''}`, s.faqCount > 0],
  ];
  const edit = `/admin/societies/${s.id}/edit`;
  return (
    <SidePanel label={`Society: ${s.name}`} position={position} onClose={onClose} onPrev={onPrev} onNext={onNext}
      footer={(
        <div className="flex gap-2">
          <a href={edit} className="flex-1 inline-flex items-center justify-center h-9 rounded-lg bg-teal-700 text-[13px] font-medium text-white hover:bg-teal-800">Edit society</a>
          {live && <a href={live} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-slate-200 px-3 text-[13px] text-slate-700 hover:bg-slate-50"><AdminIcon name="external" className="w-4 h-4 text-slate-400" /> View live</a>}
        </div>
      )}>
      {images.length > 0 ? (
        <div className="px-5 pt-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={images[photo] || images[0]} alt={`${s.name} photo ${photo + 1}`} className="w-full aspect-[16/9] rounded-lg object-cover bg-slate-100" />
          {images.length > 1 && (
            <div className="mt-2 flex gap-1.5 overflow-x-auto">
              {images.map((src, i) => (
                <button key={src + i} type="button" onClick={() => setPhoto(i)} aria-label={`Photo ${i + 1}`}
                  className={`shrink-0 rounded-md overflow-hidden ring-2 ${i === photo ? 'ring-teal-600' : 'ring-transparent hover:ring-slate-300'}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" loading="lazy" className="w-12 h-9 object-cover" />
                </button>
              ))}
              {s.imageCount > images.length && <span className="self-center text-[12px] text-slate-500 px-1">+{s.imageCount - images.length}</span>}
            </div>
          )}
        </div>
      ) : (
        <div className="mx-5 mt-4 grid place-items-center rounded-lg border border-dashed border-slate-200 py-5 text-center">
          <AdminIcon name="upload" className="w-5 h-5 text-slate-300" />
          <p className="mt-1 text-[12px] text-slate-500">No photos yet. <a href={edit} className="text-teal-700 hover:underline">Add photos</a></p>
        </div>
      )}

      <div className="px-5 pt-3 pb-3">
        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
          {inactive ? <Pill>Inactive</Pill> : <Pill tone="green">Active</Pill>}
          <Pill tone={TYPE_TONE[s.project_type]}>{cap(s.project_type)}</Pill>
          {s.is_featured && <Pill tone="amber">Featured</Pill>}
        </div>
        <h3 className="text-[17px] font-semibold text-slate-900 leading-snug">{s.name}</h3>
        <p className="text-[13px] text-slate-500 mt-0.5 flex items-center gap-1">
          <AdminIcon name="pin" className="w-3.5 h-3.5 text-slate-400" />
          {[s.areaName, s.cityName].filter(Boolean).join(', ') || 'No area set'}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2 px-5 pb-4">
        <Stat label="Active listings" value={nf(s.activePropertyCount)} href={`/admin/listings?society=${s.id}`} />
        <Stat label="All listings" value={nf(s.propertyCount)} />
        <Stat label="Units" value={s.totalUnits ? nf(s.totalUnits) : '—'} />
      </div>

      <PanelSection title="Project">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
          <Fact label="Builder" value={s.builderName} />
          <Fact label="RERA" value={s.reraNumber} />
          <Fact label="Configuration" value={s.configuration} />
          <Fact label="Price range" value={s.priceRange} />
          <Fact label="Possession" value={s.possessionDate} />
          <Fact label="Brochure" value={s.hasBrochure ? 'Uploaded' : ''} />
        </dl>
      </PanelSection>

      <PanelSection title={`Amenities${s.amenityCount ? ` · ${s.amenityCount}` : ''}`}>
        {s.amenities?.length ? (
          <div className="flex flex-wrap gap-1.5">
            {s.amenities.map((x) => <span key={x} className="rounded-md bg-slate-100 px-2 py-0.5 text-[12px] text-slate-700">{x}</span>)}
            {s.amenityCount > s.amenities.length && <span className="px-1 text-[12px] text-slate-500">+{s.amenityCount - s.amenities.length} more</span>}
          </div>
        ) : <p className="text-[12px] text-slate-500">None listed.</p>}
      </PanelSection>

      <PanelSection title="Page content" aside={<SeoMeter score={s.seoScore} max={6} />}>
        <SeoChecklist items={checklist} />
      </PanelSection>

      <PanelSection title="Visibility">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onPin} disabled={busy}
            className={`h-9 rounded-lg border text-[13px] ${s.is_featured ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
            {s.is_featured ? '★ Featured' : '☆ Pin as featured'}
          </button>
          <button type="button" onClick={() => onActive(inactive)} disabled={busy}
            className={`h-9 rounded-lg border text-[13px] ${inactive ? 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
            {inactive ? 'Activate' : 'Deactivate'}
          </button>
        </div>
      </PanelSection>

      <PanelSection title="Danger zone">
        <button type="button" onClick={onDelete} disabled={busy} className="text-[13px] text-red-600 hover:text-red-700 hover:underline">Delete society</button>
        <p className="mt-1 text-[12px] text-slate-500">
          {s.propertyCount > 0 ? 'Has listings, so it will be deactivated instead.' : 'No listings: it will be removed.'}
          {' '}Added {timeAgo(s.createdAt) || '—'}.
        </p>
      </PanelSection>
    </SidePanel>
  );
}

function AddSocietyModal({ cities, defaultCity, defaultArea, defaultType, onClose, onDone }) {
  const [city, setCity] = useState(defaultCity);
  const areas = useAreaOptions(city);
  const [form, setForm] = useState({ name: '', project_type: defaultType, areaId: defaultArea || '', totalUnits: '', amenities: '', description: '', metaTitle: '', metaDescription: '' });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e?.preventDefault();
    if (!form.name.trim()) { setErr('Enter the society name.'); return; }
    if (!form.areaId) { setErr('Choose the area it is in.'); return; }
    setSaving(true); setErr('');
    try {
      await clientFetchJson('/admin/societies/add', { method: 'POST', body: JSON.stringify({ ...form, name: form.name.trim() }) });
      onDone(form.name.trim());
    } catch (x) {
      setErr(x.message || 'Could not add the society');
      setSaving(false);
    }
  }

  return (
    <Modal title="Add society" subtitle="Photos, brochure, RERA and FAQs can be added from Edit after saving." onClose={onClose} width="max-w-xl"
      footer={(
        <>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 px-4 text-[13px] text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="submit" form="add-society" disabled={saving} className="h-9 rounded-lg bg-teal-700 px-4 text-[13px] font-medium text-white hover:bg-teal-800 disabled:opacity-60">{saving ? 'Adding…' : 'Add society'}</button>
        </>
      )}>
      <form id="add-society" onSubmit={save} className="space-y-3">
        {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{err}</div>}
        <div className="grid sm:grid-cols-[1fr_160px] gap-3">
          <div>
            <label className={LABEL} htmlFor="soc-name">Society name</label>
            <input id="soc-name" autoFocus value={form.name} onChange={set('name')} placeholder="e.g. Shivalik Parkview" className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="soc-type">Type</label>
            <select id="soc-type" value={form.project_type} onChange={set('project_type')} className={INPUT}>
              <option value="residential">Residential</option>
              <option value="commercial">Commercial</option>
              <option value="mixed">Mixed use</option>
            </select>
          </div>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className={LABEL} htmlFor="soc-city">City</label>
            <select id="soc-city" value={city} onChange={(e) => { setCity(e.target.value); setForm((f) => ({ ...f, areaId: '' })); }} className={INPUT}>
              {cities.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className={LABEL} htmlFor="soc-area">Area</label>
            <select id="soc-area" value={form.areaId} onChange={set('areaId')} className={INPUT}>
              <option value="">{areas.length ? 'Choose area…' : 'Loading…'}</option>
              {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
        </div>
        <div className="grid sm:grid-cols-[140px_1fr] gap-3">
          <div>
            <label className={LABEL} htmlFor="soc-units">Total units</label>
            <input id="soc-units" type="number" min="0" inputMode="numeric" value={form.totalUnits} onChange={set('totalUnits')} className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="soc-amen">Amenities <span className="font-normal text-slate-400">(comma separated)</span></label>
            <input id="soc-amen" value={form.amenities} onChange={set('amenities')} placeholder="Gym, Pool, Clubhouse" className={INPUT} />
          </div>
        </div>
        <div>
          <label className={LABEL} htmlFor="soc-desc">Description <span className="font-normal text-slate-400">(optional)</span></label>
          <textarea id="soc-desc" rows={3} value={form.description} onChange={set('description')} className={`${INPUT} h-auto py-2`} />
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className={LABEL} htmlFor="soc-mt">Meta title <span className="font-normal text-slate-400">(optional)</span></label>
            <input id="soc-mt" value={form.metaTitle} onChange={set('metaTitle')} className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="soc-md">Meta description <span className="font-normal text-slate-400">(optional)</span></label>
            <input id="soc-md" value={form.metaDescription} onChange={set('metaDescription')} className={INPUT} />
          </div>
        </div>
      </form>
    </Modal>
  );
}
