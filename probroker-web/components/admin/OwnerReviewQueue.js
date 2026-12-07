'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';
import PropertyPanel from './PropertyPanel';
import { listingTitle, listingMeta, listingPrice, timeAgo } from './dashboardFormat';

// /admin/owner-listings: owner submissions waiting for review. Click a row to open it in the
// side panel (Approve / Reject at the bottom); ↑ ↓ move, A approves, Esc closes. Tick rows to
// approve or reject several at once. Reject deletes the submission (API rejectOwnerListing).

const nf = (n) => Number(n || 0).toLocaleString('en-IN');
const cap = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);
const digits = (s) => String(s || '').replace(/\D/g, '').slice(-10);

// Same owner phone + same property (place, type, BHK, price) = probably submitted twice.
const dupKey = (p) => [digits(p.contactPhone), (p.premiseName || '').trim().toLowerCase(), p.areaId, p.propertyType, p.bhk || 0, p.price || 0, p.transactionType].join('|');

function thumbOf(p) {
  const img = (p.images || []).find((i) => i?.is_primary) || (p.images || [])[0];
  return img?.url || (p.photos || []).find(Boolean) || '';
}

export default function OwnerReviewQueue({ listings, total, page, totalPages, error }) {
  const router = useRouter();
  const [gone, setGone] = useState(() => new Set()); // approved / rejected in this session
  const [busy, setBusy] = useState(() => new Set());
  const [checked, setChecked] = useState(() => new Set());
  // Checkboxes show only after "Select" is clicked; Cancel hides them and clears the selection.
  const [selectMode, setSelectMode] = useState(false);
  const exitSelect = () => { setSelectMode(false); setChecked(new Set()); };

  // Columns follow the list's own width, not the screen's: the side panel takes ~400px, so the
  // same screen can have a wide or a narrow list. Hidden columns fold into the Property line.
  const cardRef = useRef(null);
  const [listW, setListW] = useState(0);
  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setListW(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const cols = { price: listW >= 460, owner: listW >= 720, details: listW >= 1040 };
  const PROPERTY_COL = cols.details ? 'min-w-[260px] max-w-[380px] flex-1' : 'min-w-0 flex-1';
  const [openId, setOpenId] = useState(null);
  const [toast, setToast] = useState(null);

  const rows = useMemo(() => listings.filter((p) => !gone.has(p.id)), [listings, gone]);
  const dupCount = useMemo(() => {
    const m = {};
    rows.forEach((p) => { const k = dupKey(p); m[k] = (m[k] || 0) + 1; });
    return m;
  }, [rows]);
  const isDup = (p) => dupCount[dupKey(p)] > 1;
  const openIndex = rows.findIndex((r) => r.id === openId);
  const open = openIndex >= 0 ? rows[openIndex] : null;
  // total comes from the server; after router.refresh() it already excludes decided rows.
  const remaining = Math.max(0, total - listings.filter((p) => gone.has(p.id)).length);

  // Open the first submission once on wide screens, so review can start at once.
  const autoOpened = useRef(false);
  useEffect(() => {
    if (autoOpened.current || !rows.length) return;
    autoOpened.current = true;
    if (window.matchMedia('(min-width: 1280px)').matches) setOpenId(rows[0].id);
  }, [rows]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const decide = useCallback(async (items, action) => {
    if (!items.length) return;
    if (action === 'reject') {
      const what = items.length === 1 ? `"${listingTitle(items[0])}"` : `${items.length} submissions`;
      if (!window.confirm(`Reject and delete ${what}? This cannot be undone.`)) return;
    }
    const ids = items.map((p) => p.id);
    setBusy((s) => new Set([...s, ...ids]));
    // Move the panel to the next submission that is not part of this batch.
    if (openId && ids.includes(openId)) {
      const next = rows.slice(openIndex + 1).find((r) => !ids.includes(r.id)) || rows.slice(0, openIndex).reverse().find((r) => !ids.includes(r.id));
      setOpenId(next ? next.id : null);
    }
    let ok = 0;
    const failed = [];
    for (const p of items) {
      try {
        await clientFetchJson(`/admin/owner-listings/${p.id}/${action}`, { method: 'POST' });
        ok += 1;
        setGone((s) => new Set(s).add(p.id));
      } catch (e) {
        failed.push(`${p.propertyId}: ${e.message}`);
      }
    }
    setBusy((s) => { const n = new Set(s); ids.forEach((id) => n.delete(id)); return n; });
    setChecked((s) => { const n = new Set(s); ids.forEach((id) => n.delete(id)); return n; });
    if (items.length > 1 && !failed.length) setSelectMode(false); // bulk action done: leave select mode
    setToast(failed.length
      ? { type: 'error', text: `${ok} done, ${failed.length} failed. ${failed[0]}` }
      : { type: 'ok', text: `${ok} ${ok === 1 ? 'submission' : 'submissions'} ${action === 'approve' ? 'approved and now live' : 'rejected'}` });
    router.refresh();
  }, [openId, openIndex, rows, router]);

  // Keyboard: ↑ ↓ move, A approve, Esc close (not while typing).
  useEffect(() => {
    function onKey(e) {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.metaKey || e.ctrlKey) return;
      if (e.key === 'Escape') setOpenId(null);
      if (!open) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const r = rows[openIndex + (e.key === 'ArrowDown' ? 1 : -1)];
        if (r) { setOpenId(r.id); document.getElementById(`sub-${r.id}`)?.scrollIntoView({ block: 'nearest' }); }
      }
      if ((e.key === 'a' || e.key === 'A') && !busy.has(open.id)) decide([open], 'approve');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, openIndex, rows, busy, decide]);

  const allChecked = rows.length > 0 && rows.every((r) => checked.has(r.id));
  const toggleAll = () => setChecked(allChecked ? new Set() : new Set(rows.map((r) => r.id)));
  const toggle = (id) => setChecked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selected = rows.filter((r) => checked.has(r.id));
  const dupTotal = rows.filter(isDup).length;

  if (!rows.length && !error) {
    return (
      <div className="grid place-items-center rounded-xl border border-slate-200 bg-white py-24 text-center">
        <div>
          <span className="mx-auto mb-3 grid place-items-center w-14 h-14 rounded-full bg-teal-50 text-teal-700">
            <AdminIcon name="check" className="w-7 h-7" strokeWidth={2.25} />
          </span>
          <h2 className="text-[17px] font-semibold text-slate-900">All caught up</h2>
          <p className="mt-1 text-sm text-slate-500">No owner submissions are waiting for review.</p>
          <a href="/admin/listings" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-teal-700 hover:underline">
            Go to properties <AdminIcon name="arrowRight" className="w-4 h-4" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load submissions: {error}</div>}

      <div className="flex gap-4 items-start">
        <div ref={cardRef} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {/* Header: count + "Select"; in select mode, select-all + bulk actions */}
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-3 py-2 min-h-[48px]">
            {selectMode && (
              <input type="checkbox" checked={allChecked} onChange={toggleAll} aria-label="Select all"
                className="w-4 h-4 rounded border-slate-300 accent-teal-700" />
            )}
            {selectMode ? (
              <>
                <span className="text-[13px] font-medium text-slate-900">
                  {selected.length ? `${selected.length} selected` : 'Select submissions'}
                </span>
                <button type="button" onClick={toggleAll} className="text-[12px] text-teal-700 hover:underline">
                  {allChecked ? 'Clear all' : `Select all ${rows.length}`}
                </button>
                <div className="ml-auto flex gap-2">
                  <button type="button" disabled={!selected.length} onClick={() => decide(selected, 'reject')}
                    className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-40 disabled:pointer-events-none">
                    Reject{selected.length ? ` ${selected.length}` : ''}
                  </button>
                  <button type="button" disabled={!selected.length} onClick={() => decide(selected, 'approve')}
                    className="h-8 rounded-lg bg-teal-700 px-3 text-[13px] font-medium text-white hover:bg-teal-800 disabled:opacity-40 disabled:pointer-events-none">
                    Approve{selected.length ? ` ${selected.length}` : ''}
                  </button>
                  <button type="button" onClick={exitSelect} className="h-8 rounded-lg px-2.5 text-[13px] text-slate-500 hover:bg-slate-100 hover:text-slate-900">
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <span className="text-[13px] text-slate-900"><span className="font-semibold tabular-nums">{nf(remaining)}</span> waiting for review</span>
                {dupTotal > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[12px] text-amber-800 ring-1 ring-inset ring-amber-600/20">
                    {dupTotal} look like duplicates
                  </span>
                )}
                <div className="ml-auto flex items-center gap-3">
                  {cols.details && <span className="text-[12px] text-slate-400">↑ ↓ move · A approve · Esc close</span>}
                  <button type="button" onClick={() => setSelectMode(true)}
                    className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-700 hover:border-slate-300">
                    <span className="w-3.5 h-3.5 rounded-[3px] border border-slate-400" aria-hidden="true" /> Select
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Column labels (same column flags as the rows) */}
          <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
            {selectMode && <span className="w-4 shrink-0" />}
            <span className="w-12 shrink-0" />
            <span className={PROPERTY_COL}>Property</span>
            {cols.details && <span className="min-w-0 flex-1">Details</span>}
            {cols.owner && <span className="w-[190px] shrink-0">Owner</span>}
            {cols.price && <span className="w-[92px] shrink-0 text-right">Price</span>}
            <span className="w-[68px] shrink-0" />
          </div>

          {/* List */}
          <ul className="overflow-y-auto h-[calc(100vh-215px)] min-h-[360px] divide-y divide-slate-100">
            {rows.map((p) => {
              const on = p.id === openId;
              const isBusy = busy.has(p.id);
              const thumb = thumbOf(p);
              const phone = digits(p.contactPhone);
              const place = [p.areaName, p.cityName].filter(Boolean).join(', ');
              const details = [
                p.sqft ? `${nf(p.sqft)} ft²` : '',
                p.furnishing ? cap(String(p.furnishing).replace(/-/g, ' ')) : '',
                p.floorNumber !== null && p.floorNumber !== undefined ? `Floor ${p.floorNumber}${p.totalFloors ? `/${p.totalFloors}` : ''}` : '',
              ].filter(Boolean);
              return (
                <li key={p.id} id={`sub-${p.id}`}
                  onClick={() => (selectMode ? toggle(p.id) : setOpenId(on ? null : p.id))}
                  className={`group relative flex items-center gap-3 px-3 py-2 cursor-pointer transition-colors ${on ? 'bg-teal-50/70' : checked.has(p.id) ? 'bg-teal-50/40' : 'hover:bg-slate-50'} ${isBusy ? 'opacity-50 pointer-events-none' : ''}`}>
                  {on && <span className="absolute left-0 inset-y-0 w-0.5 bg-teal-700" />}
                  {selectMode && (
                    <input type="checkbox" checked={checked.has(p.id)} onChange={() => toggle(p.id)} onClick={(e) => e.stopPropagation()}
                      aria-label={`Select ${p.propertyId}`} className="w-4 h-4 rounded border-slate-300 accent-teal-700 shrink-0" />
                  )}
                  <span className="w-12 h-9 rounded-md overflow-hidden bg-slate-100 shrink-0 grid place-items-center text-slate-400">
                    {thumb
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={thumb} alt="" className="w-full h-full object-cover" loading="lazy" />
                      : <AdminIcon name={p.category === 'commercial' ? 'office' : 'home'} className="w-4 h-4" />}
                  </span>

                  {/* Property (hidden columns fold into its second line) */}
                  <div className={PROPERTY_COL}>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`truncate text-[13.5px] font-medium ${on ? 'text-teal-900' : 'text-slate-900'}`}>{listingTitle(p)}</span>
                      {isDup(p) && <span className="shrink-0 rounded bg-amber-50 px-1.5 py-px text-[11px] text-amber-800 ring-1 ring-inset ring-amber-600/20">Duplicate?</span>}
                    </div>
                    <div className="truncate text-[12px] text-slate-500">
                      {place || '—'} · {p.transactionType === 'rent' ? 'Rent' : 'Sell'}
                      {!cols.owner && <> · {p.contactName || 'Owner'}</>}
                      {!cols.price && <> · <span className="font-medium text-slate-700">{listingPrice(p)}</span></>}
                    </div>
                  </div>

                  {/* Details: one line of tags, clipped (never wraps onto other columns) */}
                  {cols.details && (
                    <div className="min-w-0 flex-1 flex items-center gap-1.5 overflow-hidden" title={details.join(' · ')}>
                      {details.length
                        ? details.map((d) => <span key={d} className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-[12px] text-slate-600 whitespace-nowrap">{d}</span>)
                        : <span className="text-[12px] text-slate-400">—</span>}
                    </div>
                  )}

                  {/* Owner */}
                  {cols.owner && (
                    <div className="w-[190px] shrink-0 min-w-0">
                      <div className="truncate text-[13px] text-slate-800">{p.contactName || 'No name'}</div>
                      {phone
                        ? <a href={`tel:+91${phone}`} onClick={(e) => e.stopPropagation()} className="block text-[12px] leading-4 text-slate-500 tabular-nums hover:text-teal-700">+91 {phone}</a>
                        : <div className="text-[12px] text-slate-400">No phone</div>}
                    </div>
                  )}

                  {/* Price */}
                  {cols.price && (
                    <div className="w-[92px] shrink-0 text-right">
                      <div className="text-[13.5px] font-semibold text-slate-900 tabular-nums">{listingPrice(p)}</div>
                      <div className="text-[11px] text-slate-500">{timeAgo(p.submittedAt || p.createdAt)}</div>
                    </div>
                  )}

                  {/* Quick actions */}
                  <div className="flex gap-1 w-[68px] shrink-0 justify-end" onClick={(e) => e.stopPropagation()}>
                    <button type="button" onClick={() => decide([p], 'reject')} title="Reject" aria-label={`Reject ${p.propertyId}`}
                      className="grid place-items-center w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600">
                      <AdminIcon name="close" className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => decide([p], 'approve')} title="Approve" aria-label={`Approve ${p.propertyId}`}
                      className="grid place-items-center w-8 h-8 rounded-lg bg-teal-700 text-white hover:bg-teal-800">
                      <AdminIcon name="check" className="w-4 h-4" strokeWidth={2.25} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-3 py-2 text-[13px] text-slate-600">
              <span>Page {page} of {totalPages}</span>
              <div className="flex gap-1">
                {page > 1 && <a href={`/admin/owner-listings?page=${page - 1}`} className="h-8 inline-flex items-center rounded-md border border-slate-200 px-3 hover:bg-slate-50">Previous</a>}
                {page < totalPages && <a href={`/admin/owner-listings?page=${page + 1}`} className="h-8 inline-flex items-center rounded-md border border-slate-200 px-3 hover:bg-slate-50">Next</a>}
              </div>
            </div>
          )}
        </div>

        {open && (
          <PropertyPanel
            key={open.id}
            property={open}
            review
            index={openIndex + 1}
            total={rows.length}
            onClose={() => setOpenId(null)}
            onPrev={openIndex > 0 ? () => setOpenId(rows[openIndex - 1].id) : null}
            onNext={openIndex < rows.length - 1 ? () => setOpenId(rows[openIndex + 1].id) : null}
            notice={isDup(open) ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-900">
                <strong className="font-semibold">Possible duplicate.</strong> The same owner submitted this property {dupCount[dupKey(open)]} times. Approve one and reject the rest.
              </div>
            ) : null}
            footer={(
              <footer className="shrink-0 grid grid-cols-2 gap-2 border-t border-slate-200 bg-white p-3">
                <button type="button" disabled={busy.has(open.id)} onClick={() => decide([open], 'reject')}
                  className="inline-flex items-center justify-center gap-1.5 h-10 rounded-lg border border-slate-200 text-[13px] font-medium text-slate-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50">
                  <AdminIcon name="close" className="w-4 h-4" /> Reject
                </button>
                <button type="button" disabled={busy.has(open.id)} onClick={() => decide([open], 'approve')}
                  className="inline-flex items-center justify-center gap-1.5 h-10 rounded-lg bg-teal-700 text-[13px] font-medium text-white hover:bg-teal-800 disabled:opacity-50">
                  <AdminIcon name="check" className="w-4 h-4" strokeWidth={2.25} /> Approve &amp; publish
                </button>
              </footer>
            )}
          />
        )}
      </div>

      {toast && (
        <div role="status" className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[130] rounded-lg px-4 py-2.5 text-[13px] shadow-lg ${toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-slate-900 text-white'}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
}
