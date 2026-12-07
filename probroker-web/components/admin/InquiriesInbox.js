'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import { API_URL } from '@/lib/config';
import AdminIcon from './AdminIcon';
import LeadPanel, { LeadStatusPill, digits10, initialsOf, AVATAR_TONES } from './LeadPanel';
import useElementWidth from './useElementWidth';
import { listingTitle, timeAgo } from './dashboardFormat';

// /admin/inquiries: lead inbox. Status tabs, filters in the URL, a list whose columns follow its
// own width, and a lead panel on the right. Keys: ↑ ↓ move, C marks contacted, Esc closes.

const TABS = [['', 'All'], ['new', 'New'], ['contacted', 'Contacted'], ['closed', 'Closed']];
const nf = (n) => Number(n || 0).toLocaleString('en-IN');
const CONTROL = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-700 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15';

export default function InquiriesInbox({ query, inquiries, total, page, perPage, totalPages, statusCounts, error }) {
  const router = useRouter();
  const formRef = useRef(null);
  const [openId, setOpenId] = useState(null);
  const [patches, setPatches] = useState({});
  const [toast, setToast] = useState(null);
  const [cardRef, listW] = useElementWidth();

  const rows = useMemo(() => inquiries.map((i) => ({ ...i, ...(patches[i.id] || {}) })), [inquiries, patches]);
  const openIndex = rows.findIndex((r) => r.id === openId);
  const open = openIndex >= 0 ? rows[openIndex] : null;

  // Columns from the list's own width (see useElementWidth).
  const cols = { status: listW >= 520, about: listW >= 680, message: listW >= 1080 };
  const LEAD_COL = cols.about ? 'w-[230px] shrink-0 min-w-0' : 'min-w-0 flex-1';

  const href = useCallback((over = {}) => {
    const next = { ...query, page: '', ...over };
    const qs = new URLSearchParams(Object.entries(next).filter(([k, v]) => v && !(k === 'page' && v === '1'))).toString();
    return `/admin/inquiries${qs ? `?${qs}` : ''}`;
  }, [query]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const setStatus = useCallback(async (lead, status) => {
    if (lead.status === status) return;
    const prev = lead.status;
    setPatches((m) => ({ ...m, [lead.id]: { ...m[lead.id], status } }));
    try {
      await clientFetchJson(`/admin/inquiries/${lead.id}/status`, { method: 'POST', body: JSON.stringify({ status }) });
      setToast(`${lead.name || 'Lead'} marked ${status}`);
      router.refresh(); // tab counts
    } catch (e) {
      setPatches((m) => ({ ...m, [lead.id]: { ...m[lead.id], status: prev } }));
      setToast(`Could not update: ${e.message}`);
    }
  }, [router]);

  useEffect(() => {
    function onKey(e) {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.metaKey || e.ctrlKey) return;
      if (e.key === 'Escape') setOpenId(null);
      if (!open) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const r = rows[openIndex + (e.key === 'ArrowDown' ? 1 : -1)];
        if (r) { setOpenId(r.id); document.getElementById(`lead-${r.id}`)?.scrollIntoView({ block: 'nearest' }); }
      }
      if (e.key === 'c' || e.key === 'C') setStatus(open, 'contacted');
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, openIndex, rows, setStatus]);

  const first = total ? (page - 1) * perPage + 1 : 0;
  const last = Math.min(total, page * perPage);
  const hasFilters = query.q || query.range || query.type || query.verified;
  const clearHref = href({ q: '', range: '', type: '', verified: '' });

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load inquiries: {error}</div>}

      <div className="flex gap-4 items-start">
        <div ref={cardRef} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {/* Status tabs + export */}
          <div className="flex items-center gap-1 border-b border-slate-200 px-2.5 overflow-x-auto">
            {TABS.map(([s, label]) => {
              const on = (query.status || '') === s;
              const count = s ? statusCounts[s] || 0 : statusCounts.all;
              return (
                <a key={s || 'all'} href={href({ status: s })}
                  className={`relative inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-[13px] ${on ? 'text-slate-900 font-medium' : 'text-slate-500 hover:text-slate-800'}`}>
                  {label}
                  {count !== undefined && <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? 'bg-teal-50 text-teal-700' : 'bg-slate-100 text-slate-500'}`}>{nf(count)}</span>}
                  {on && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-teal-700" />}
                </a>
              );
            })}
            <a href={`${API_URL}/admin/inquiries/export`} className="ml-auto inline-flex shrink-0 items-center gap-1.5 h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] text-slate-700 hover:border-slate-300 whitespace-nowrap">
              <AdminIcon name="download" className="w-4 h-4 text-slate-400" /> Export CSV
            </a>
          </div>

          {/* Filters */}
          <form ref={formRef} method="get" action="/admin/inquiries" className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-2.5 py-2">
            {query.status && <input type="hidden" name="status" value={query.status} />}
            <div className="relative flex-1 min-w-[200px]">
              <svg className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m20 20-3.5-3.5" /></svg>
              <input type="search" name="q" defaultValue={query.q} placeholder="Search name, phone, email or property ID…" className={`${CONTROL} w-full pl-8`} />
            </div>
            <select name="range" defaultValue={query.range} onChange={() => formRef.current.requestSubmit()} className={CONTROL} aria-label="Received">
              <option value="">Any time</option>
              <option value="1d">Last 24 hours</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
            <select name="type" defaultValue={query.type} onChange={() => formRef.current.requestSubmit()} className={CONTROL} aria-label="Lead type">
              <option value="">All leads</option>
              <option value="property">About a property</option>
              <option value="general">General enquiries</option>
            </select>
            <select name="verified" defaultValue={query.verified} onChange={() => formRef.current.requestSubmit()} className={CONTROL} aria-label="Phone verified">
              <option value="">Phone: any</option>
              <option value="true">OTP verified</option>
              <option value="false">Not verified</option>
            </select>
            <button type="submit" className="h-9 rounded-lg bg-slate-900 px-3.5 text-[13px] font-medium text-white hover:bg-slate-800">Search</button>
            {hasFilters && <a href={clearHref} className="h-9 inline-flex items-center px-2 text-[13px] text-slate-500 hover:text-slate-900">Clear</a>}
          </form>

          {/* Column labels */}
          <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500">
            <span className="w-9 shrink-0" />
            <span className={LEAD_COL}>Lead</span>
            {cols.about && <span className="min-w-0 flex-1">Interested in</span>}
            {cols.message && <span className="w-[260px] shrink-0">Message</span>}
            {cols.status && <span className="w-[88px] shrink-0">Status</span>}
            <span className="w-[76px] shrink-0 text-right">Received</span>
          </div>

          {/* List */}
          <ul className="overflow-y-auto h-[calc(100vh-268px)] min-h-[360px] divide-y divide-slate-100">
            {rows.map((lead) => {
              const on = lead.id === openId;
              const p = lead.property;
              const phone = digits10(lead.phone);
              const about = p ? listingTitle(p) : lead.propertyId ? lead.propertyId : 'General enquiry';
              const aboutSub = p ? [p.areaName, p.cityName].filter(Boolean).join(', ') : lead.propertyId ? 'Property not found' : 'Not about one property';
              return (
                <li key={lead.id} id={`lead-${lead.id}`} onClick={() => setOpenId(on ? null : lead.id)}
                  className={`relative flex items-center gap-3 px-3 py-2 cursor-pointer transition-colors ${on ? 'bg-teal-50/70' : 'hover:bg-slate-50'}`}>
                  {on && <span className="absolute left-0 inset-y-0 w-0.5 bg-teal-700" />}
                  <span className={`grid place-items-center w-9 h-9 rounded-full text-[12px] font-semibold shrink-0 ${AVATAR_TONES[(lead.name || '').length % AVATAR_TONES.length]}`}>
                    {initialsOf(lead.name)}
                  </span>

                  {/* Lead */}
                  <div className={LEAD_COL}>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className={`truncate text-[13.5px] font-medium ${on ? 'text-teal-900' : 'text-slate-900'}`}>{lead.name || 'No name'}</span>
                      {lead.phoneVerified && <span title="Phone verified by OTP" className="shrink-0 text-teal-700"><AdminIcon name="check" className="w-3.5 h-3.5" strokeWidth={2.5} /></span>}
                      {lead.phoneInquiries > 1 && <span title={`${lead.phoneInquiries} inquiries from this number`} className="shrink-0 rounded bg-violet-50 px-1.5 py-px text-[11px] text-violet-700">×{lead.phoneInquiries}</span>}
                    </div>
                    <div className="truncate text-[12px] text-slate-500 tabular-nums">
                      {phone ? `+91 ${phone}` : lead.phone || 'No phone'}
                      {!cols.about && <span> · {about}</span>}
                    </div>
                  </div>

                  {/* Interested in */}
                  {cols.about && (
                    <div className="min-w-0 flex-1">
                      <div className={`truncate text-[13px] ${p ? 'text-slate-800' : 'text-slate-500 italic'}`}>{about}</div>
                      <div className="truncate text-[12px] text-slate-500">{aboutSub}</div>
                    </div>
                  )}

                  {/* Message */}
                  {cols.message && (
                    <div className="w-[260px] shrink-0 truncate text-[12.5px] text-slate-500" title={lead.message || ''}>
                      {lead.message || <span className="text-slate-300">—</span>}
                    </div>
                  )}

                  {cols.status && <div className="w-[88px] shrink-0"><LeadStatusPill status={lead.status} /></div>}

                  <div className="w-[76px] shrink-0 text-right text-[12px] text-slate-500" title={lead.createdAt ? new Date(lead.createdAt).toLocaleString('en-IN') : ''}>
                    {timeAgo(lead.createdAt)}
                  </div>
                </li>
              );
            })}
            {rows.length === 0 && (
              <li className="py-20 text-center">
                <span className="mx-auto mb-2 grid place-items-center w-11 h-11 rounded-full bg-slate-100 text-slate-400"><AdminIcon name="inbox" /></span>
                <div className="text-sm text-slate-500">No inquiries {hasFilters || query.status ? 'match these filters' : 'yet'}</div>
                {(hasFilters || query.status) && <a href="/admin/inquiries" className="mt-2 inline-block text-sm text-teal-700 hover:underline">Show all inquiries</a>}
              </li>
            )}
          </ul>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-2.5 py-2 text-[13px] text-slate-600">
            <span className="tabular-nums">{nf(first)}–{nf(last)} of {nf(total)}</span>
            {totalPages > 1 && (
              <div className="flex items-center gap-1">
                {page > 1
                  ? <a href={href({ page: String(page - 1) })} className="h-8 inline-flex items-center rounded-md border border-slate-200 px-3 hover:bg-slate-50">‹ Newer</a>
                  : <span className="h-8 inline-flex items-center rounded-md border border-slate-100 px-3 text-slate-300">‹ Newer</span>}
                <span className="px-2 tabular-nums text-slate-500">Page {nf(page)} of {nf(totalPages)}</span>
                {page < totalPages
                  ? <a href={href({ page: String(page + 1) })} className="h-8 inline-flex items-center rounded-md border border-slate-200 px-3 hover:bg-slate-50">Older ›</a>
                  : <span className="h-8 inline-flex items-center rounded-md border border-slate-100 px-3 text-slate-300">Older ›</span>}
              </div>
            )}
          </div>
        </div>

        {open && (
          <LeadPanel
            key={open.id}
            lead={open}
            index={first + openIndex}
            total={total}
            onClose={() => setOpenId(null)}
            onPrev={openIndex > 0 ? () => setOpenId(rows[openIndex - 1].id) : null}
            onNext={openIndex < rows.length - 1 ? () => setOpenId(rows[openIndex + 1].id) : null}
            onStatus={(s) => setStatus(open, s)}
            searchHref={(q) => href({ q, status: '', page: '' })}
          />
        )}
      </div>

      {toast && (
        <div role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[130] rounded-lg bg-slate-900 px-4 py-2.5 text-[13px] text-white shadow-lg">{toast}</div>
      )}
    </div>
  );
}
