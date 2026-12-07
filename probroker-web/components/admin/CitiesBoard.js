'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';
import { TREND_COLORS } from './TrendChart';
import { INPUT, LABEL, nf, Pill, Modal, useToast } from './sheetKit';

// /admin/cities: few cities, so one card each with its numbers and links into the
// Areas / Societies / Properties sheets already filtered to that city.

export default function CitiesBoard({ cities, error, initialAdd }) {
  const router = useRouter();
  const [adding, setAdding] = useState(initialAdd);
  const [toastNode, toast] = useToast();

  const totals = cities.reduce((t, c) => ({
    active: t.active + c.activePropertyCount, areas: t.areas + c.areaCount, societies: t.societies + c.societyCount,
  }), { active: 0, areas: 0, societies: 0 });

  function closeAdd() {
    setAdding(false);
    if (initialAdd) router.replace('/admin/cities');
  }

  return (
    <div className="space-y-4">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load cities: {error}</div>}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <Total label={cities.length === 1 ? 'city' : 'cities'} value={cities.length} />
        <Total label="active listings" value={totals.active} />
        <Total label="areas" value={totals.areas} />
        <Total label="societies" value={totals.societies} />
        <button type="button" onClick={() => setAdding(true)} className="ml-auto inline-flex items-center gap-1.5 h-9 rounded-lg bg-teal-700 px-3.5 text-[13px] font-medium text-white hover:bg-teal-800">
          <AdminIcon name="plus" className="w-4 h-4" /> Add city
        </button>
      </div>

      {cities.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center">
          <AdminIcon name="city" className="w-8 h-8 mx-auto text-slate-300" />
          <p className="mt-2 text-sm text-slate-600">No cities yet.</p>
          <button type="button" onClick={() => setAdding(true)} className="mt-2 text-[13px] text-teal-700 hover:underline">Add the first city</button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
          {cities.map((c) => <CityCard key={c.id} city={c} share={totals.active ? c.activePropertyCount / totals.active : 0} />)}
        </div>
      )}

      {adding && <AddCityModal onClose={closeAdd} onDone={(name) => { closeAdd(); toast(`${name} added`); router.refresh(); }} />}
      {toastNode}
    </div>
  );
}

function Total({ label, value }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <span className="text-[18px] font-semibold text-slate-900 tabular-nums">{nf(value)}</span>
      <span className="text-[13px] text-slate-500">{label}</span>
    </div>
  );
}

function CityCard({ city: c, share }) {
  const sale = Math.max(0, c.activePropertyCount - c.rentCount);
  const salePct = c.activePropertyCount ? (sale / c.activePropertyCount) * 100 : 0;
  const inactive = c.isActive === false;
  const links = [
    ['Areas', c.areaCount, `/admin/areas?city=${c.slug}`],
    ['Societies', c.societyCount, `/admin/societies?city=${c.slug}`],
    ['Listings', c.propertyCount, `/admin/listings?city=${c.slug}`],
  ];
  return (
    <article className="rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
      <header className="flex items-start gap-3 px-4 pt-4">
        <span className="grid place-items-center w-10 h-10 rounded-lg bg-teal-50 text-teal-700 shrink-0">
          <AdminIcon name="city" className="w-5 h-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-[16px] font-semibold text-slate-900 truncate">{c.name}</h3>
            {inactive ? <Pill>Inactive</Pill> : <Pill tone="green">Live</Pill>}
          </div>
          <p className="text-[12px] text-slate-500 truncate">{c.state || 'State not set'} · /{c.slug}/</p>
        </div>
        <a href={`/${c.slug}/`} target="_blank" rel="noreferrer" aria-label={`Open ${c.name} page on the site`} title="View live"
          className="grid place-items-center w-8 h-8 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600">
          <AdminIcon name="external" className="w-4 h-4" />
        </a>
      </header>

      <div className="px-4 pt-4">
        <div className="flex items-baseline justify-between">
          <div>
            <div className="text-[26px] font-semibold text-slate-900 tabular-nums leading-none">{nf(c.activePropertyCount)}</div>
            <div className="mt-1 text-[12px] text-slate-500">active listings</div>
          </div>
          <div className="text-right text-[12px] text-slate-500">{Math.round(share * 100)}% of all</div>
        </div>
        {c.activePropertyCount > 0 && (
          <div className="mt-3">
            <div className="flex h-2 gap-0.5 rounded-full overflow-hidden" role="img" aria-label={`${nf(sale)} for sale, ${nf(c.rentCount)} for rent`}>
              {sale > 0 && <span className="h-full rounded-l-full" style={{ width: `${salePct}%`, background: TREND_COLORS.listings }} />}
              {c.rentCount > 0 && <span className="h-full rounded-r-full flex-1" style={{ background: TREND_COLORS.inquiries }} />}
            </div>
            <div className="mt-1.5 flex gap-4 text-[12px] text-slate-600">
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ background: TREND_COLORS.listings }} />Sale <b className="font-medium tabular-nums">{nf(sale)}</b></span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-sm" style={{ background: TREND_COLORS.inquiries }} />Rent <b className="font-medium tabular-nums">{nf(c.rentCount)}</b></span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 border-t border-slate-100">
        {links.map(([label, n, url], i) => (
          <a key={label} href={url} className={`group px-4 py-3 hover:bg-slate-50 ${i ? 'border-l border-slate-100' : ''}`}>
            <div className="text-[15px] font-semibold text-slate-900 tabular-nums">{nf(n)}</div>
            <div className="text-[12px] text-slate-500 group-hover:text-teal-700">{label} →</div>
          </a>
        ))}
      </div>
      <footer className="flex items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/60 px-4 py-2 text-[12px] text-slate-500 mt-auto">
        <span>{c.featuredAreaCount ? `${nf(c.featuredAreaCount)} featured area${c.featuredAreaCount > 1 ? 's' : ''}` : 'No featured areas'}</span>
        <a href={`/admin/areas?city=${c.slug}&action=add`} className="text-teal-700 hover:underline">+ Add area</a>
      </footer>
    </article>
  );
}

function AddCityModal({ onClose, onDone }) {
  const [name, setName] = useState('');
  const [state, setState] = useState('Gujarat');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) { setErr('Enter the city name.'); return; }
    setSaving(true); setErr('');
    try {
      await clientFetchJson('/admin/cities/add', { method: 'POST', body: JSON.stringify({ name: name.trim(), state: state.trim() }) });
      onDone(name.trim());
    } catch (x) {
      setErr(x.message || 'Could not add the city');
      setSaving(false);
    }
  }

  return (
    <Modal title="Add city" subtitle="The city page goes live at /city-name/ once it has areas and listings." onClose={onClose} width="max-w-md"
      footer={(
        <>
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 px-4 text-[13px] text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="submit" form="add-city" disabled={saving} className="h-9 rounded-lg bg-teal-700 px-4 text-[13px] font-medium text-white hover:bg-teal-800 disabled:opacity-60">{saving ? 'Adding…' : 'Add city'}</button>
        </>
      )}>
      <form id="add-city" onSubmit={save} className="space-y-3">
        {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{err}</div>}
        <div>
          <label className={LABEL} htmlFor="city-name">City name</label>
          <input id="city-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Vadodara" className={INPUT} />
        </div>
        <div>
          <label className={LABEL} htmlFor="city-state">State</label>
          <input id="city-state" value={state} onChange={(e) => setState(e.target.value)} className={INPUT} />
        </div>
      </form>
    </Modal>
  );
}
