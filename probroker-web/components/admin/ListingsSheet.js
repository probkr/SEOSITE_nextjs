'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';
import PropertyPanel from './PropertyPanel';
import PropertyEditModal from './PropertyEditModal';
import StatusPill from './StatusPill';
import { listingTitle, listingPrice, timeAgo } from './dashboardFormat';

// /admin/listings: spreadsheet-style grid. Click a row to open the property in a panel docked on
// the right (an overlay below xl). Arrow keys move between rows while the panel is open.

const TABS = ['', 'active', 'pending', 'sold', 'rented', 'inactive'];
const SORTS = [
  ['newest', 'Newest first'],
  ['oldest', 'Oldest first'],
  ['price_desc', 'Price: high to low'],
  ['price_asc', 'Price: low to high'],
];
const nf = (n) => Number(n || 0).toLocaleString('en-IN');
const cap = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);
const CONTROL = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-700 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15';

export default function ListingsSheet({ query, listings, total, page, perPage, totalPages, cities, statusCounts, error }) {
  const router = useRouter();
  const formRef = useRef(null);
  const [openId, setOpenId] = useState(null);
  const [editId, setEditId] = useState(null);
  // Optimistic edits (status / verified) and deletions, so the grid updates before the refetch.
  const [patches, setPatches] = useState({});
  const [deleted, setDeleted] = useState(() => new Set());

  const rows = useMemo(
    () => listings.filter((p) => !deleted.has(p.propertyId)).map((p) => ({ ...p, ...(patches[p.propertyId] || {}) })),
    [listings, patches, deleted],
  );
  const openIndex = rows.findIndex((r) => r.propertyId === openId);
  const open = openIndex >= 0 ? rows[openIndex] : null;

  // Builds a listings URL from the current filters plus overrides; filter changes go back to page 1.
  const href = useCallback((over = {}) => {
    const next = { ...query, page: '', ...over };
    const qs = new URLSearchParams(Object.entries(next).filter(([k, v]) => v && !(k === 'page' && v === '1'))).toString();
    return `/admin/listings${qs ? `?${qs}` : ''}`;
  }, [query]);

  // ?open=<id> keeps the selected property in the URL (shareable, survives refresh).
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('open');
    if (id) setOpenId(id);
  }, []);
  const select = useCallback((id) => {
    setOpenId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('open', id); else url.searchParams.delete('open');
    window.history.replaceState(null, '', url);
  }, []);

  // Keyboard: ↑/↓ move between rows, Esc closes the panel. Ignored while typing in a field.
  useEffect(() => {
    function onKey(e) {
      if (!openId || editId) return;
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.key === 'Escape') select(null);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const i = Math.min(rows.length - 1, Math.max(0, openIndex + (e.key === 'ArrowDown' ? 1 : -1)));
        if (rows[i]) {
          select(rows[i].propertyId);
          document.getElementById(`row-${rows[i].propertyId}`)?.scrollIntoView({ block: 'nearest' });
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId, editId, openIndex, rows, select]);

  // ---- Actions (shared with the panel) ----
  async function setStatus(p, status) {
    if (status === p.status) return;
    const prev = p.status;
    setPatches((m) => ({ ...m, [p.propertyId]: { ...m[p.propertyId], status } }));
    try {
      await clientFetchJson(`/admin/listings/${p.propertyId}/status`, { method: 'POST', body: JSON.stringify({ status }) });
      router.refresh();
    } catch (e) {
      setPatches((m) => ({ ...m, [p.propertyId]: { ...m[p.propertyId], status: prev } }));
      alert(`Could not change status: ${e.message}`);
    }
  }
  async function setVerified(p, verified) {
    setPatches((m) => ({ ...m, [p.propertyId]: { ...m[p.propertyId], isVerified: verified } }));
    try {
      await clientFetchJson(`/admin/listings/${p.propertyId}/verify`, { method: 'POST', body: JSON.stringify({ verified }) });
    } catch (e) {
      setPatches((m) => ({ ...m, [p.propertyId]: { ...m[p.propertyId], isVerified: !verified } }));
      alert(`Could not update Verified: ${e.message}`);
    }
  }
  async function remove(p) {
    if (!window.confirm(`Delete ${p.propertyId} (${listingTitle(p)})? This cannot be undone.`)) return;
    try {
      await clientFetchJson(`/admin/listings/${p.propertyId}/delete`, { method: 'POST' });
      // Open the next row (or the previous one at the end) so review can continue.
      const next = rows[openIndex + 1] || rows[openIndex - 1];
      setDeleted((s) => new Set(s).add(p.propertyId));
      select(next ? next.propertyId : null);
      router.refresh();
    } catch (e) {
      alert(`Could not delete: ${e.message}`);
    }
  }
  const actions = { setStatus, setVerified, remove, edit: (p) => setEditId(p.propertyId) };

  const first = total ? (page - 1) * perPage + 1 : 0;
  const last = Math.min(total, page * perPage);
  const hasFilters = query.q || query.city || query.verified || query.date_from || query.date_to;

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load properties: {error}</div>}

      <div className={`flex gap-4 items-start ${open ? 'xl:pr-0' : ''}`}>
        {/* Sheet */}
        <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {/* Status tabs */}
          <div className="flex items-center gap-1 border-b border-slate-200 px-3 overflow-x-auto">
            {TABS.map((s) => {
              const on = (query.status || '') === s;
              const count = s ? statusCounts[s] : statusCounts.all;
              if (s && !count && !on) return null;
              return (
                <a key={s || 'all'} href={href({ status: s })}
                  className={`relative inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-[13px] ${on ? 'text-slate-900 font-medium' : 'text-slate-500 hover:text-slate-800'}`}>
                  {s ? cap(s) : 'All'}
                  {count !== undefined && <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? 'bg-teal-50 text-teal-700' : 'bg-slate-100 text-slate-500'}`}>{nf(count)}</span>}
                  {on && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-teal-700" />}
                </a>
              );
            })}
            {/* Page actions live in the tab row, so no separate title block is needed. */}
            <div className="ml-auto flex shrink-0 items-center gap-2 pl-3">
              <a href="/admin/owner-listings" className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-700 hover:border-slate-300 whitespace-nowrap">
                <AdminIcon name="hourglass" className="w-4 h-4 text-slate-400" /> Pending approval
              </a>
              <a href="/admin/import" className="inline-flex items-center gap-1.5 h-8 rounded-lg bg-teal-700 px-3 text-[13px] font-medium text-white hover:bg-teal-800 whitespace-nowrap">
                <AdminIcon name="upload" className="w-4 h-4" /> Import
              </a>
            </div>
          </div>

          {/* Toolbar */}
          <form ref={formRef} method="get" action="/admin/listings" className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-2.5 py-2">
            {query.status && <input type="hidden" name="status" value={query.status} />}
            {query.area && <input type="hidden" name="area" value={query.area} />}
            {query.society && <input type="hidden" name="society" value={query.society} />}
            <div className="relative flex-1 min-w-[220px]">
              <svg className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m20 20-3.5-3.5" /></svg>
              <input type="search" name="q" defaultValue={query.q} placeholder="Search title, society or property ID…" className={`${CONTROL} w-full pl-8`} />
            </div>
            <select name="city" defaultValue={query.city} onChange={() => formRef.current.requestSubmit()} className={CONTROL} aria-label="City">
              <option value="">All cities</option>
              {cities.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
            <select name="verified" defaultValue={query.verified} onChange={() => formRef.current.requestSubmit()} className={CONTROL} aria-label="Verified">
              <option value="">Verified: any</option>
              <option value="true">Verified only</option>
              <option value="false">Not verified</option>
            </select>
            <div className="flex items-center gap-1">
              <input type="date" name="date_from" defaultValue={query.date_from} className={CONTROL} aria-label="Added from" />
              <span className="text-slate-400 text-xs">to</span>
              <input type="date" name="date_to" defaultValue={query.date_to} className={CONTROL} aria-label="Added to" />
            </div>
            <select name="sort" defaultValue={query.sort || 'newest'} onChange={() => formRef.current.requestSubmit()} className={CONTROL} aria-label="Sort">
              {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <button type="submit" className="h-9 rounded-lg bg-slate-900 px-3.5 text-[13px] font-medium text-white hover:bg-slate-800">Apply</button>
            {hasFilters && <a href={href({ q: '', city: '', verified: '', date_from: '', date_to: '' })} className="h-9 inline-flex items-center px-2 text-[13px] text-slate-500 hover:text-slate-900">Clear</a>}
            <input type="hidden" name="per_page" value={query.per_page} disabled={!query.per_page} />
          </form>

          {/* Grid */}
          <div className="overflow-auto h-[calc(100vh-212px)] min-h-[360px]">
            <table className="w-full border-separate border-spacing-0 text-[13px]">
              <thead>
                <tr className="text-left text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  {[
                    ['#', 'w-12 text-center sticky left-0 z-20'],
                    ['ID', ''], ['Property', 'min-w-[240px]'], ['Location', 'min-w-[150px]'], ['Type', ''],
                    ['Size', 'text-right'], ['Price', 'text-right'], ['Deal', ''], ['Status', ''], ['Verified', 'text-center'], ['Posted by', ''], ['Added', 'text-right'],
                  ].map(([h, cls]) => (
                    <th key={h} className={`sticky top-0 z-10 bg-slate-50 border-b border-r border-slate-200 px-2.5 py-1.5 whitespace-nowrap font-medium ${cls}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((p, i) => {
                  const on = p.propertyId === openId;
                  const td = `border-b border-r border-slate-100 px-2.5 py-[5px] whitespace-nowrap ${on ? 'bg-teal-50/70' : 'bg-white group-hover:bg-slate-50'}`;
                  return (
                    <tr key={p.propertyId} id={`row-${p.propertyId}`} onClick={() => select(on ? null : p.propertyId)}
                      className="group cursor-pointer" aria-selected={on}>
                      <td className={`${td} sticky left-0 z-[5] text-center text-[11px] tabular-nums ${on ? '!bg-teal-700 text-white' : 'text-slate-400 !bg-slate-50'}`}>{first + i}</td>
                      <td className={`${td} font-mono text-[12px] text-slate-500`}>{p.propertyId}</td>
                      <td className={`${td} max-w-[320px]`}>
                        <span className={`block truncate ${on ? 'text-teal-900 font-medium' : 'text-slate-900'}`}>{listingTitle(p)}</span>
                      </td>
                      <td className={`${td} max-w-[200px] truncate text-slate-600`}>{[p.areaName, p.cityName].filter(Boolean).join(', ') || '—'}</td>
                      <td className={`${td} text-slate-600`}>{cap(p.propertyType || '')}{p.category === 'commercial' ? <span className="text-slate-400"> · Comm.</span> : ''}</td>
                      <td className={`${td} text-right tabular-nums text-slate-600`}>{p.sqft ? `${nf(p.sqft)} ft²` : '—'}</td>
                      <td className={`${td} text-right tabular-nums font-medium text-slate-900`}>{listingPrice(p)}</td>
                      <td className={`${td} text-slate-600`}>{p.transactionType === 'rent' ? 'Rent' : 'Sale'}</td>
                      <td className={td}><StatusPill status={p.status} /></td>
                      <td className={`${td} text-center`} onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={() => setVerified(p, !p.isVerified)} aria-pressed={!!p.isVerified}
                          title={p.isVerified ? 'Verified: click to remove' : 'Click to mark Verified'}
                          className={`inline-grid place-items-center w-5 h-5 rounded border transition-colors ${p.isVerified ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-300 hover:border-teal-600'}`}>
                          {p.isVerified && <AdminIcon name="check" className="w-3.5 h-3.5" strokeWidth={2.5} />}
                        </button>
                      </td>
                      <td className={`${td} text-slate-600`}>{p.listingType === 'owner' ? 'Owner' : cap(p.listingType || 'broker')}</td>
                      <td className={`${td} text-right text-slate-500`} title={p.createdAt ? new Date(p.createdAt).toLocaleString('en-IN') : ''}>{timeAgo(p.createdAt)}</td>
                    </tr>
                  );
                })}
                {rows.length === 0 && (
                  <tr><td colSpan={12} className="py-16 text-center text-sm text-slate-500">
                    No properties found{hasFilters ? <> · <a href={href({ q: '', city: '', verified: '', date_from: '', date_to: '' })} className="text-teal-700 hover:underline">clear filters</a></> : ''}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Footer: range, rows per page, pager */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-2.5 py-2 text-[13px] text-slate-600">
            <div className="flex items-center gap-3">
              <span className="tabular-nums">{nf(first)}–{nf(last)} of {nf(total)}</span>
              <label className="flex items-center gap-1.5 text-slate-500">
                Rows
                <select defaultValue={String(perPage)} onChange={(e) => router.push(href({ per_page: e.target.value }))} className="h-8 rounded-md border border-slate-200 bg-white px-2 text-[13px]">
                  {[20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              {open === null && rows.length > 0 && <span className="hidden md:inline text-slate-400">Tip: click a row to open it, then use ↑ ↓ to move</span>}
            </div>
            <Pager page={page} totalPages={totalPages} href={(n) => href({ page: String(n) })} />
          </div>
        </div>

        {/* Docked panel (xl+) / overlay (smaller) */}
        {open && (
          <PropertyPanel
            key={open.propertyId}
            property={open}
            index={first + openIndex}
            total={total}
            onClose={() => select(null)}
            onPrev={openIndex > 0 ? () => select(rows[openIndex - 1].propertyId) : null}
            onNext={openIndex < rows.length - 1 ? () => select(rows[openIndex + 1].propertyId) : null}
            actions={actions}
          />
        )}
      </div>

      {editId && <PropertyEditModal propertyId={editId} onClose={() => setEditId(null)} onSaved={() => router.refresh()} />}
    </div>
  );
}

function Pager({ page, totalPages, href }) {
  if (totalPages <= 1) return null;
  const pages = [];
  for (let n = 1; n <= totalPages; n += 1) {
    if (n === 1 || n === totalPages || Math.abs(n - page) <= 1) pages.push(n);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }
  const btn = 'inline-grid place-items-center min-w-8 h-8 px-2 rounded-md text-[13px] tabular-nums';
  return (
    <nav className="flex items-center gap-1" aria-label="Pages">
      {page > 1
        ? <a href={href(page - 1)} className={`${btn} border border-slate-200 hover:bg-slate-50`} aria-label="Previous page">‹</a>
        : <span className={`${btn} border border-slate-100 text-slate-300`}>‹</span>}
      {pages.map((n, i) => (n === '…'
        ? <span key={`g${i}`} className="px-1 text-slate-400">…</span>
        : <a key={n} href={href(n)} aria-current={n === page ? 'page' : undefined}
            className={`${btn} ${n === page ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'}`}>{nf(n)}</a>))}
      {page < totalPages
        ? <a href={href(page + 1)} className={`${btn} border border-slate-200 hover:bg-slate-50`} aria-label="Next page">›</a>
        : <span className={`${btn} border border-slate-100 text-slate-300`}>›</span>}
    </nav>
  );
}
