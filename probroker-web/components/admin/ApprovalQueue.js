'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';
import { listingTitle, listingMeta, listingPrice, isCommercial, timeAgo } from './dashboardFormat';

// Dashboard approval queue: newest owner submissions with Approve / Reject.
// Same endpoints as /admin/owner-listings (OwnerListingsTable). Reject deletes the submission.
export default function ApprovalQueue({ items = [] }) {
  const router = useRouter();
  const [list, setList] = useState(items);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  // router.refresh() sends a fresh queue from the server; show it.
  useEffect(() => { setList(items); }, [items]);

  async function act(item, action) {
    if (action === 'reject' && !window.confirm(`Reject and delete "${listingTitle(item)}"? This cannot be undone.`)) return;
    setBusy(item.id);
    setError('');
    try {
      await clientFetchJson(`/admin/owner-listings/${item.id}/${action}`, { method: 'POST' });
      setList((l) => l.filter((x) => x.id !== item.id));
      router.refresh(); // update the counts and refill the queue
    } catch (e) {
      setError(e.message || `Could not ${action} this listing`);
    } finally {
      setBusy('');
    }
  }

  if (!list.length) {
    return (
      <div className="flex flex-col items-center justify-center text-center py-10 px-4">
        <span className="text-slate-300 mb-2"><AdminIcon name="check" className="w-7 h-7" /></span>
        <div className="text-sm text-slate-500">All caught up, nothing to review</div>
      </div>
    );
  }

  return (
    <div className="px-5 pb-2">
      {error && <div className="mb-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {list.map((o) => (
          <li key={o.id} className={`flex items-center gap-3 py-2.5 ${busy === o.id ? 'opacity-50' : ''}`}>
            <span className="grid place-items-center w-8 h-8 rounded-lg bg-teal-50 text-teal-700 shrink-0">
              <AdminIcon name={isCommercial(o) ? 'office' : 'home'} className="w-4 h-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-medium text-slate-900 truncate">{listingTitle(o)}</div>
              <div className="text-xs text-slate-500 truncate">{listingMeta(o)}</div>
              {/* Phones: price and time move under the title so the buttons keep their room. */}
              <div className="sm:hidden text-xs mt-0.5">
                <span className="font-semibold text-slate-900 tabular-nums">{listingPrice(o)}</span>
                <span className="text-slate-500"> · {timeAgo(o.submittedAt || o.createdAt)}</span>
              </div>
            </div>
            <div className="text-right shrink-0 hidden sm:block">
              <div className="text-[13px] font-semibold text-slate-900 tabular-nums">{listingPrice(o)}</div>
              <div className="text-[11px] text-slate-500">{timeAgo(o.submittedAt || o.createdAt)}</div>
            </div>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!!busy}
                onClick={() => act(o, 'reject')}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => act(o, 'approve')}
                className="rounded-md bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800 disabled:cursor-not-allowed"
              >
                Approve
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
