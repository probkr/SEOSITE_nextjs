'use client';

import { useCallback, useEffect, useState } from 'react';
import { clientFetchJson } from '@/lib/api';
import Badge from '@/components/admin/Badge';

// Admin > Paid Users: every bought plan (Subscription) with its user, dates, status, contacts and
// payment. Status comes from the dates: Active until expires_at, then Expired. "Expire now" ends a
// plan early; "+1 month" extends it (from today if it already expired).
// API: GET /admin/paid-users, POST /admin/paid-users/:id/expire | /extend.

const rupee = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const FILTERS = [['all', 'All'], ['active', 'Active'], ['expired', 'Expired']];

function Stat({ icon, label, value, sub, tone = 'text-gray-900' }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-500">{label}</span>
        <span className="text-lg">{icon}</span>
      </div>
      <div className={`text-2xl font-extrabold mt-1 ${tone}`}>{value}</div>
      {sub && <div className="text-[11px] text-gray-400 mt-0.5">{sub}</div>}
    </div>
  );
}

function StatusCell({ sub }) {
  if (sub.status === 'active') {
    return (
      <div>
        <Badge color="green">Active</Badge>
        <div className={`text-[11px] mt-1 ${sub.days_left <= 7 ? 'text-amber-600 font-semibold' : 'text-gray-500'}`}>{sub.days_left} day{sub.days_left === 1 ? '' : 's'} left</div>
      </div>
    );
  }
  return (
    <div>
      <Badge color="gray">Expired</Badge>
      {sub.ended_early && <div className="text-[11px] text-gray-500 mt-1">Ended by admin</div>}
    </div>
  );
}

export default function PaidUsersClient() {
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [open, setOpen] = useState(null); // id of the row showing features

  const load = useCallback(async () => {
    setError('');
    try {
      const params = new URLSearchParams({ status, page: String(page) });
      if (search) params.set('q', search);
      setData(await clientFetchJson(`/admin/paid-users?${params}`));
    } catch (e) {
      setError(e.message);
    }
  }, [status, search, page]);

  useEffect(() => { load(); }, [load]);

  async function act(sub, action) {
    const text = action === 'expire'
      ? `End ${sub.name || sub.phone}'s ${sub.planName} now? Its contacts stop working.`
      : `Add 1 month to ${sub.name || sub.phone}'s ${sub.planName}?`;
    if (!confirm(text)) return;
    setBusyId(sub.id);
    try {
      await clientFetchJson(`/admin/paid-users/${sub.id}/${action}`, { method: 'POST', body: action === 'extend' ? JSON.stringify({ months: 1 }) : undefined });
      await load();
    } catch (e) {
      alert('Error: ' + e.message);
    } finally {
      setBusyId(null);
    }
  }

  const st = data?.stats;
  return (
    <div>
      <div className="flex items-start justify-between gap-4 flex-wrap mb-5">
        <div>
          <h1 className="text-xl font-bold text-gray-900">👑 Paid Users</h1>
          <p className="text-sm text-gray-500">Everyone who bought a plan. A plan is active from the payment date until its end date (start + months).</p>
        </div>
      </div>

      {st && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
          <Stat icon="✅" label="Active plans" value={st.active} sub={`${st.activeUsers} user${st.activeUsers === 1 ? '' : 's'}`} tone="text-emerald-600" />
          <Stat icon="⌛" label="Expired plans" value={st.expired} />
          <Stat icon="💰" label="Revenue this month" value={rupee(st.revenueMonth)} />
          <Stat icon="📈" label="Total revenue" value={rupee(st.revenue)} />
        </div>
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
        <div className="inline-flex rounded-lg border border-gray-200 bg-white p-1">
          {FILTERS.map(([key, label]) => (
            <button key={key} type="button" onClick={() => { setStatus(key); setPage(1); }} className={`px-4 py-1.5 rounded-md text-sm font-semibold ${status === key ? 'bg-btn text-white' : 'text-gray-600 hover:bg-gray-50'}`}>
              {label}
            </button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); setPage(1); }} className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, phone, plan, coupon" className="w-72 border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white" />
          <button type="submit" className="bg-btn hover:bg-btn-hover text-white rounded-lg px-4 py-2 text-sm font-semibold">Search</button>
          {search && <button type="button" onClick={() => { setQ(''); setSearch(''); setPage(1); }} className="text-sm text-gray-500 hover:underline">Clear</button>}
        </form>
      </div>

      {error && <div className="bg-red-100 text-red-800 px-4 py-2.5 rounded-lg mb-4 text-sm">{error}</div>}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-[11px] uppercase text-gray-500">
            <tr>
              <th className="text-left px-4 py-2.5">User</th>
              <th className="text-left px-3 py-2.5">Plan</th>
              <th className="text-left px-3 py-2.5">Paid</th>
              <th className="text-left px-3 py-2.5">Contacts</th>
              <th className="text-left px-3 py-2.5">Start → End</th>
              <th className="text-left px-3 py-2.5">Status</th>
              <th className="text-left px-3 py-2.5">Actions</th>
            </tr>
          </thead>
          <tbody>
            {!data && !error && <tr><td colSpan={7} className="text-center py-10 text-gray-400">Loading…</td></tr>}
            {data?.items.map((s) => (
              <tr key={s.id} className="border-t border-gray-100 align-top">
                <td className="px-4 py-3">
                  <div className="font-semibold text-gray-900">{s.name || '—'}</div>
                  <div className="text-xs text-gray-500">+91 {s.phone}</div>
                </td>
                <td className="px-3 py-3">
                  <div className="font-semibold text-gray-900">{s.planName}</div>
                  <div className="text-xs text-gray-500">{s.months} month{s.months === 1 ? '' : 's'}{s.planCode ? ` · ${s.planCode}` : ''}</div>
                  {s.features.length > 0 && (
                    <button type="button" onClick={() => setOpen(open === s.id ? null : s.id)} className="text-[11px] font-semibold text-primary hover:underline mt-1">
                      {open === s.id ? 'Hide' : `${s.features.length} feature${s.features.length === 1 ? "" : "s"}`}
                    </button>
                  )}
                  {open === s.id && (
                    <ul className="mt-1 space-y-0.5">
                      {s.features.map((f) => <li key={f} className="text-[11px] text-gray-600">✓ {f}</li>)}
                    </ul>
                  )}
                </td>
                <td className="px-3 py-3">
                  <div className="font-semibold text-gray-900">{rupee(s.amount)}</div>
                  {s.promoCode && <div className="text-[11px] text-emerald-700">{s.promoCode} −{s.promoPercent}%</div>}
                  {s.razorpayPaymentId ? <div className="text-[10px] text-gray-400 font-mono">{s.razorpayPaymentId}</div> : <div className="text-[10px] text-gray-400">no online payment</div>}
                </td>
                <td className="px-3 py-3">
                  {s.legacy ? (
                    <span className="text-[11px] text-gray-500">{s.credits} (added to free coins)</span>
                  ) : (
                    <>
                      <div className="font-semibold text-gray-900">{s.credits_left} <span className="font-normal text-gray-400">/ {s.credits} left</span></div>
                      <div className="w-24 h-1.5 bg-gray-100 rounded-full mt-1 overflow-hidden">
                        <div className="h-full bg-primary" style={{ width: `${s.credits ? Math.round((s.credits_used / s.credits) * 100) : 0}%` }} />
                      </div>
                      <div className="text-[10px] text-gray-400 mt-0.5">{s.credits_used} used</div>
                    </>
                  )}
                </td>
                <td className="px-3 py-3 whitespace-nowrap text-xs text-gray-700">
                  <div>{day(s.start_at)}</div>
                  <div className="text-gray-400">→ {day(s.expires_at)}</div>
                </td>
                <td className="px-3 py-3"><StatusCell sub={s} /></td>
                <td className="px-3 py-3 whitespace-nowrap">
                  {s.status === 'active' && (
                    <button type="button" disabled={busyId === s.id} onClick={() => act(s, 'expire')} className="text-xs rounded px-2.5 py-1.5 mr-1 border border-gray-200 hover:border-red-300 hover:text-red-600">Expire now</button>
                  )}
                  <button type="button" disabled={busyId === s.id} onClick={() => act(s, 'extend')} className="text-xs rounded px-2.5 py-1.5 bg-btn hover:bg-btn-hover text-white">+1 month</button>
                </td>
              </tr>
            ))}
            {data && !data.items.length && <tr><td colSpan={7} className="text-center py-10 text-gray-400">{search || status !== 'all' ? 'No plans match.' : 'No one has bought a plan yet.'}</td></tr>}
          </tbody>
        </table>
      </div>

      {data && data.pages > 1 && (
        <div className="flex items-center justify-center gap-3 mt-4 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-3 py-1.5 rounded border border-gray-200 bg-white disabled:opacity-40">← Prev</button>
          <span className="text-gray-500">Page {data.page} of {data.pages} · {data.total} plans</span>
          <button type="button" disabled={page >= data.pages} onClick={() => setPage(page + 1)} className="px-3 py-1.5 rounded border border-gray-200 bg-white disabled:opacity-40">Next →</button>
        </div>
      )}
    </div>
  );
}
