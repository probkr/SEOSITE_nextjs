'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';
import useElementWidth from './useElementWidth';
import { timeAgo } from './dashboardFormat';
import {
  CONTROL, INPUT, LABEL, nf, makeHref, Tabs, SearchBox, SheetFooter, Pill, SeoMeter, SeoChecklist,
  PanelSection, Stat, SidePanel, Modal, useToast, useRowKeys,
} from './sheetKit';

// /admin/areas: city tabs, filters in the URL, a sheet whose columns follow its own width, and a
// right panel with stats, an SEO checklist and actions. Keys: ↑ ↓ move, Esc closes.

const rowId = (id) => `area-${id}`;

export default function AreasSheet({ query, areas, total, page, perPage, totalPages, cities, cityCounts, error }) {
  const router = useRouter();
  const formRef = useRef(null);
  const [openId, setOpenId] = useState(null);
  const [patches, setPatches] = useState({});
  const [adding, setAdding] = useState(query.action === 'add');
  const [busy, setBusy] = useState(false);
  const [toastNode, toast] = useToast();
  const [cardRef, W] = useElementWidth();

  const href = useMemo(() => makeHref('/admin/areas', query), [query]);
  const rows = useMemo(() => areas.map((a) => ({ ...a, ...(patches[a.id] || {}) })), [areas, patches]);
  const index = rows.findIndex((r) => r.id === openId);
  const open = index >= 0 ? rows[index] : null;
  const cols = { city: W >= 560 && !query.city, societies: W >= 640, seo: W >= 760, updated: W >= 920 };
  const currentCity = cities.find((c) => c.slug === query.city || c.id === query.city);

  const close = useCallback(() => setOpenId(null), []);
  useRowKeys({ enabled: !adding, rows, index, onSelect: setOpenId, onClose: close, rowId });

  async function act(area, path, body, patch, done) {
    const prev = { ...area };
    if (patch) setPatches((m) => ({ ...m, [area.id]: { ...m[area.id], ...patch } }));
    setBusy(true);
    try {
      const res = await clientFetchJson(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined });
      toast(res?.message || done);
      router.refresh();
      return res;
    } catch (e) {
      if (patch) setPatches((m) => ({ ...m, [area.id]: { ...m[area.id], ...Object.fromEntries(Object.keys(patch).map((k) => [k, prev[k]])) } }));
      toast(e.message || 'Something went wrong', true);
      return null;
    } finally {
      setBusy(false);
    }
  }

  const togglePin = (a) => act(a, `/admin/areas/toggle-featured/${a.id}`, null, { is_featured: !a.is_featured }, a.is_featured ? `${a.name} unpinned` : `${a.name} pinned as featured`);
  const setActive = (a, active) => act(a, `/admin/areas/set-active/${a.id}`, { active }, { isActive: active }, `${a.name} ${active ? 'activated' : 'deactivated'}`);
  async function remove(a) {
    if (!window.confirm(`Delete "${a.name}"?\n\nAreas with societies can't be deleted. Areas with properties are deactivated instead.`)) return;
    const res = await act(a, `/admin/areas/delete/${a.id}`, null, null, `${a.name} deleted`);
    if (res && !/inactive/i.test(res.message || '')) setOpenId(null);
  }

  function closeAdd() {
    setAdding(false);
    if (query.action) router.replace(href({ action: '', page: String(page) }));
  }

  const tabs = [{ value: '', label: 'All cities', count: cityCounts.all || 0 },
    ...cities.map((c) => ({ value: c.slug, label: c.name, count: cityCounts[c.id] || 0 }))];
  const hasFilters = query.q || query.status || query.featured;
  const submit = () => formRef.current?.requestSubmit();
  const th = 'sticky top-0 z-10 bg-slate-50 border-b border-slate-200 px-2.5 py-1.5 text-left text-[12px] font-medium text-slate-500 whitespace-nowrap';
  const td = 'px-2.5 py-[7px] border-b border-slate-100 whitespace-nowrap';

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load areas: {error}</div>}

      <div className="flex gap-4 items-start">
        <div ref={cardRef} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <Tabs tabs={tabs} active={query.city} href={(v) => href({ city: v })}
            right={(
              <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 h-8 rounded-lg bg-teal-700 px-3 text-[13px] font-medium text-white hover:bg-teal-800 whitespace-nowrap">
                <AdminIcon name="plus" className="w-4 h-4" /> Add area
              </button>
            )} />

          <form ref={formRef} method="get" action="/admin/areas" className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-2.5 py-2">
            {query.city && <input type="hidden" name="city" value={query.city} />}
            {query.per_page && <input type="hidden" name="per_page" value={query.per_page} />}
            <SearchBox defaultValue={query.q} placeholder="Search areas…" />
            <select name="status" defaultValue={query.status} onChange={submit} className={CONTROL} aria-label="Status">
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            <select name="featured" defaultValue={query.featured} onChange={submit} className={CONTROL} aria-label="Featured">
              <option value="">All areas</option>
              <option value="true">Featured only</option>
            </select>
            <select name="sort" defaultValue={query.sort || 'name'} onChange={submit} className={CONTROL} aria-label="Sort">
              <option value="name">Name A–Z</option>
              <option value="properties">Most properties</option>
              <option value="societies">Most societies</option>
              <option value="updated">Recently updated</option>
              <option value="seo">Thinnest content first</option>
            </select>
            {hasFilters && <a href={href({ q: '', status: '', featured: '' })} className="text-[13px] text-slate-500 hover:text-slate-800 px-1">Clear</a>}
          </form>

          <div className="overflow-auto h-[calc(100vh-262px)] min-h-[360px]">
            {rows.length === 0 ? (
              <div className="grid place-items-center h-full text-center p-8">
                <div>
                  <AdminIcon name="pin" className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="mt-2 text-sm text-slate-600">No areas match these filters.</p>
                  {hasFilters && <a href={href({ q: '', status: '', featured: '' })} className="mt-1 inline-block text-[13px] text-teal-700 hover:underline">Clear filters</a>}
                </div>
              </div>
            ) : (
              <table className="w-full text-[13px] border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th className={`${th} w-10 text-right`}>#</th>
                    <th className={th}>Area</th>
                    {cols.city && <th className={th}>City</th>}
                    <th className={`${th} text-right`}>Properties</th>
                    {cols.societies && <th className={`${th} text-right`}>Societies</th>}
                    {cols.seo && <th className={th}>Content</th>}
                    <th className={th}>Status</th>
                    {cols.updated && <th className={th}>Updated</th>}
                    <th className={`${th} w-10`}><span className="sr-only">Featured</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a, i) => {
                    const on = a.id === openId;
                    return (
                      <tr key={a.id} id={rowId(a.id)} onClick={() => setOpenId(on ? null : a.id)} aria-selected={on}
                        className={`cursor-pointer ${on ? 'bg-teal-50/70' : 'hover:bg-slate-50'} ${a.isActive === false ? 'text-slate-400' : 'text-slate-700'}`}>
                        <td className={`${td} text-right text-[12px] text-slate-400 tabular-nums`}>{nf((page - 1) * perPage + i + 1)}</td>
                        <td className={`${td} max-w-[260px]`}>
                          <div className={`truncate font-medium ${a.isActive === false ? 'text-slate-500' : 'text-slate-900'}`}>{a.name}</div>
                        </td>
                        {cols.city && <td className={td}>{a.cityName || <span className="text-slate-300">—</span>}</td>}
                        <td className={`${td} text-right tabular-nums`}>
                          {nf(a.activePropertyCount)}
                          {a.propertyCount > a.activePropertyCount && <span className="text-[11px] text-slate-400"> / {nf(a.propertyCount)}</span>}
                        </td>
                        {cols.societies && <td className={`${td} text-right tabular-nums`}>{nf(a.societyCount)}</td>}
                        {cols.seo && <td className={td}><SeoMeter score={a.seoScore} max={7} /></td>}
                        <td className={td}>{a.isActive === false ? <Pill>Inactive</Pill> : <Pill tone="green">Active</Pill>}</td>
                        {cols.updated && <td className={`${td} text-[12px] text-slate-500`}>{timeAgo(a.updatedAt || a.createdAt) || '—'}</td>}
                        <td className={`${td} text-center`}>
                          <button type="button" onClick={(e) => { e.stopPropagation(); togglePin(a); }} disabled={busy}
                            aria-label={a.is_featured ? `Unpin ${a.name}` : `Pin ${a.name} as featured`} title={a.is_featured ? 'Featured: click to unpin' : 'Pin as featured'}
                            className={`grid place-items-center w-7 h-7 rounded-md ${a.is_featured ? 'text-amber-500 hover:bg-amber-50' : 'text-slate-300 hover:text-slate-500 hover:bg-slate-100'}`}>
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill={a.is_featured ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path strokeLinejoin="round" d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z" /></svg>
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
          <AreaPanel area={open} position={`${nf((page - 1) * perPage + index + 1)} of ${nf(total)}`} busy={busy}
            onClose={close} onPrev={index > 0 ? () => setOpenId(rows[index - 1].id) : null}
            onNext={index < rows.length - 1 ? () => setOpenId(rows[index + 1].id) : null}
            onPin={() => togglePin(open)} onActive={(v) => setActive(open, v)} onDelete={() => remove(open)} />
        )}
      </div>

      {adding && <AddAreaModal cities={cities} defaultCityId={currentCity?.id || cities[0]?.id || ''} onClose={closeAdd}
        onDone={(name) => { closeAdd(); toast(`${name} added`); router.refresh(); }} />}
      {toastNode}
    </div>
  );
}

function AreaPanel({ area: a, position, busy, onClose, onPrev, onNext, onPin, onActive, onDelete }) {
  const inactive = a.isActive === false;
  const live = a.citySlug && a.slug ? `/${a.citySlug}/${a.slug}/` : null;
  const checklist = [
    ['Description', a.seo?.description], ['Overview', a.seo?.overview], ['Price overview', a.seo?.priceOverview],
    ['Connectivity', a.seo?.connectivity], ['Meta title', a.seo?.metaTitle], ['Meta description', a.seo?.metaDescription],
    [`FAQs${a.faqCount ? ` (${a.faqCount})` : ''}`, a.faqCount > 0],
  ];
  return (
    <SidePanel label={`Area: ${a.name}`} position={position} onClose={onClose} onPrev={onPrev} onNext={onNext}
      footer={(
        <div className="flex gap-2">
          <a href={`/admin/areas/${a.id}/edit`} className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-teal-700 text-[13px] font-medium text-white hover:bg-teal-800">Edit content</a>
          {live && <a href={live} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-slate-200 px-3 text-[13px] text-slate-700 hover:bg-slate-50"><AdminIcon name="external" className="w-4 h-4 text-slate-400" /> View live</a>}
        </div>
      )}>
      <div className="px-5 pt-4 pb-3">
        <div className="flex items-center gap-1.5 mb-1.5">
          {inactive ? <Pill>Inactive</Pill> : <Pill tone="green">Active</Pill>}
          {a.is_featured && <Pill tone="amber">Featured</Pill>}
        </div>
        <h3 className="text-[17px] font-semibold text-slate-900 leading-snug">{a.name}</h3>
        <p className="text-[13px] text-slate-500 mt-0.5">{a.cityName || 'No city'}{live && <span className="text-slate-400"> · {live}</span>}</p>
      </div>

      <div className="grid grid-cols-3 gap-2 px-5 pb-4">
        <Stat label="Active listings" value={nf(a.activePropertyCount)} href={`/admin/listings?area=${a.id}`} />
        <Stat label="All listings" value={nf(a.propertyCount)} />
        <Stat label="Societies" value={nf(a.societyCount)} href={`/admin/societies?city=${a.citySlug || ''}&area=${a.id}`} />
      </div>

      <PanelSection title="Page content" aside={<SeoMeter score={a.seoScore} max={7} />}>
        <SeoChecklist items={checklist} />
        {a.seoScore < 7 && <p className="mt-2 text-[12px] text-slate-500">Fill the missing parts in <a href={`/admin/areas/${a.id}/edit`} className="text-teal-700 hover:underline">Edit content</a> to help this page rank.</p>}
      </PanelSection>

      {(a.metaTitle || a.metaDescription) && (
        <PanelSection title="Search preview">
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="text-[14px] text-blue-700 leading-snug line-clamp-1">{a.metaTitle || a.name}</div>
            <div className="text-[12px] text-emerald-700 truncate">allflats.in{live || ''}</div>
            <div className="text-[12px] text-slate-600 mt-0.5 line-clamp-2">{a.metaDescription}</div>
          </div>
        </PanelSection>
      )}

      <PanelSection title="Visibility">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onPin} disabled={busy}
            className={`h-9 rounded-lg border text-[13px] ${a.is_featured ? 'border-amber-300 bg-amber-50 text-amber-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
            {a.is_featured ? '★ Featured' : '☆ Pin as featured'}
          </button>
          <button type="button" onClick={() => onActive(inactive)} disabled={busy}
            className={`h-9 rounded-lg border text-[13px] ${inactive ? 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
            {inactive ? 'Activate' : 'Deactivate'}
          </button>
        </div>
        <p className="mt-2 text-[12px] text-slate-500">Inactive areas are hidden from the site and from search filters.</p>
      </PanelSection>

      <PanelSection title="Danger zone">
        <button type="button" onClick={onDelete} disabled={busy} className="text-[13px] text-red-600 hover:text-red-700 hover:underline">Delete area</button>
        <p className="mt-1 text-[12px] text-slate-500">
          {a.societyCount > 0 ? `Has ${nf(a.societyCount)} societies, so it can't be deleted.` : a.propertyCount > 0 ? 'Has listings, so it will be deactivated instead.' : 'No listings or societies: it will be removed.'}
        </p>
      </PanelSection>
    </SidePanel>
  );
}

function AddAreaModal({ cities, defaultCityId, onClose, onDone }) {
  const [form, setForm] = useState({ name: '', cityId: defaultCityId, description: '', metaTitle: '', metaDescription: '' });
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e?.preventDefault();
    if (!form.name.trim()) { setErr('Enter the area name.'); return; }
    if (!form.cityId) { setErr('Choose a city.'); return; }
    setSaving(true); setErr('');
    try {
      await clientFetchJson('/admin/areas/add', { method: 'POST', body: JSON.stringify({ ...form, name: form.name.trim() }) });
      onDone(form.name.trim());
    } catch (x) {
      setErr(x.message || 'Could not add the area');
      setSaving(false);
    }
  }

  return (
    <Modal title="Add area" subtitle="A new locality page. You can write its full content after adding it." onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 px-4 text-[13px] text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="submit" form="add-area" disabled={saving} className="h-9 rounded-lg bg-teal-700 px-4 text-[13px] font-medium text-white hover:bg-teal-800 disabled:opacity-60">{saving ? 'Adding…' : 'Add area'}</button>
        </>
      )}>
      <form id="add-area" onSubmit={save} className="space-y-3">
        {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{err}</div>}
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className={LABEL} htmlFor="area-name">Area name</label>
            <input id="area-name" autoFocus value={form.name} onChange={set('name')} placeholder="e.g. Science City" className={INPUT} />
          </div>
          <div>
            <label className={LABEL} htmlFor="area-city">City</label>
            <select id="area-city" value={form.cityId} onChange={set('cityId')} className={INPUT}>
              {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className={LABEL} htmlFor="area-desc">Short description <span className="font-normal text-slate-400">(optional)</span></label>
          <textarea id="area-desc" rows={3} value={form.description} onChange={set('description')} className={`${INPUT} h-auto py-2`} />
        </div>
        <div>
          <label className={LABEL} htmlFor="area-mt">Meta title <span className="font-normal text-slate-400">(blank = “Properties in {form.name || 'Area'} | AllFlats”)</span></label>
          <input id="area-mt" value={form.metaTitle} onChange={set('metaTitle')} className={INPUT} />
        </div>
        <div>
          <label className={LABEL} htmlFor="area-md">Meta description <span className="font-normal text-slate-400">(optional)</span></label>
          <textarea id="area-md" rows={2} value={form.metaDescription} onChange={set('metaDescription')} className={`${INPUT} h-auto py-2`} />
        </div>
      </form>
    </Modal>
  );
}
