'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import AdminIcon from './AdminIcon';
import useElementWidth from './useElementWidth';
import { CONTROL, nf, makeHref, Tabs, SearchBox, SheetFooter, useRowKeys } from './sheetKit';
import PaidUserPanel, { StagePill, rupee, fmtDay } from './PaidUserPanel';

// /admin/paid-users: one row per paying user. Stage tabs (Active, Expiring soon, Grace period,
// Expired, Churned), filters in the URL (plan, first purchase date, expiry date), and a details
// card on the right with every plan the user bought.

const rowId = (phone) => `pu-${phone}`;
const AVATAR = ['bg-violet-100 text-violet-700', 'bg-teal-100 text-teal-700', 'bg-amber-100 text-amber-800', 'bg-sky-100 text-sky-700', 'bg-rose-100 text-rose-700'];
const tone = (s) => AVATAR[[...String(s)].reduce((t, c) => t + c.charCodeAt(0), 0) % AVATAR.length];

export default function PaidUsersBoard({ query, data, error }) {
  const router = useRouter();
  const formRef = useRef(null);
  const [openPhone, setOpenPhone] = useState(null);
  const [cardRef, W] = useElementWidth();
  const href = useMemo(() => makeHref('/admin/paid-users', query), [query]);

  const rows = data.items || [];
  const counts = data.counts || {};
  const rules = data.rules || { expiringDays: 7, graceDays: 7, churnDays: 30 };
  const index = rows.findIndex((r) => r.phone === openPhone);
  const open = index >= 0 ? rows[index] : null;
  const cols = { plan: W >= 620, city: W >= 820, plans: W >= 720, spent: W >= 640, created: W >= 960, expires: W >= 520 };
  const close = useCallback(() => setOpenPhone(null), []);
  useRowKeys({ enabled: true, rows: rows.map((r) => ({ id: r.phone })), index, onSelect: setOpenPhone, onClose: close, rowId });

  const tabs = [
    { value: '', label: 'All', count: counts.all || 0 },
    { value: 'active', label: 'Active', count: counts.active || 0 },
    { value: 'expiring', label: 'Expiring soon', count: counts.expiring || 0 },
    { value: 'grace', label: 'Grace period', count: counts.grace || 0 },
    { value: 'expired', label: 'Expired', count: counts.expired || 0 },
    { value: 'churned', label: 'Churned', count: counts.churned || 0 },
  ];
  const hasFilters = query.q || query.plan || query.city || query.created_from || query.created_to || query.expires_from || query.expires_to;
  const clear = href({ q: '', plan: '', city: '', created_from: '', created_to: '', expires_from: '', expires_to: '' });
  const submit = () => formRef.current?.requestSubmit();
  const th = 'sticky top-0 z-10 bg-slate-50 border-b border-slate-200 px-2.5 py-1.5 text-left text-[12px] font-medium text-slate-500 whitespace-nowrap';
  const td = 'px-2.5 py-2 border-b border-slate-100 whitespace-nowrap';
  const STAGE_HINT = {
    expiring: `Plan ends within ${rules.expiringDays} days`,
    grace: `Plan ended in the last ${rules.graceDays} days`,
    expired: `Plan ended ${rules.graceDays}–${rules.churnDays} days ago`,
    churned: `Plan ended over ${rules.churnDays} days ago, not renewed`,
  };

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load paid users: {error}</div>}

      <div className="flex gap-4 items-start">
        <div ref={cardRef} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <Tabs tabs={tabs} active={query.stage} href={(v) => href({ stage: v })} />

          <form ref={formRef} method="get" action="/admin/paid-users" className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-2.5 py-2">
            {query.stage && <input type="hidden" name="stage" value={query.stage} />}
            <SearchBox defaultValue={query.q} placeholder="Search name, mobile or plan…" />
            <select name="plan" defaultValue={query.plan} onChange={submit} className={CONTROL} aria-label="Plan">
              <option value="">All plans</option>
              {(data.plans || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select name="city" defaultValue={query.city} onChange={submit} className={CONTROL} aria-label="City">
              <option value="">All cities</option>
              {(data.cities || []).map((c) => <option key={c} value={c}>{c}</option>)}
              <option value="unknown">City unknown</option>
            </select>
            <DateRange label="Created" from="created_from" to="created_to" query={query} onChange={submit} />
            <DateRange label="Expires" from="expires_from" to="expires_to" query={query} onChange={submit} />
            <select name="sort" defaultValue={query.sort || 'recent'} onChange={submit} className={CONTROL} aria-label="Sort">
              <option value="recent">Latest purchase</option>
              <option value="expiring">Expiring first</option>
              <option value="spent">Most spent</option>
              <option value="oldest">Oldest customer</option>
            </select>
            {hasFilters && <a href={clear} className="text-[13px] text-slate-500 hover:text-slate-800 px-1">Clear</a>}
          </form>
          {STAGE_HINT[query.stage] && <div className="border-b border-slate-100 bg-amber-50/50 px-3 py-1.5 text-[12px] text-amber-900">{STAGE_HINT[query.stage]}.</div>}

          <div className="overflow-auto h-[calc(100vh-270px)] min-h-[360px]">
            {rows.length === 0 ? (
              <div className="grid place-items-center h-full text-center p-8">
                <div>
                  <AdminIcon name="crown" className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="mt-2 text-sm text-slate-600">{counts.all ? 'No users match these filters.' : 'No paid users yet.'}</p>
                  {hasFilters && <a href={clear} className="mt-1 inline-block text-[13px] text-teal-700 hover:underline">Clear filters</a>}
                </div>
              </div>
            ) : (
              <table className="w-full text-[13px] border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th className={th}>User</th>
                    <th className={th}>Status</th>
                    {cols.plan && <th className={th}>Current plan</th>}
                    {cols.city && <th className={th}>City</th>}
                    {cols.plans && <th className={`${th} text-right`}>Plans</th>}
                    {cols.spent && <th className={`${th} text-right`}>Total paid</th>}
                    {cols.created && <th className={th}>Created on</th>}
                    {cols.expires && <th className={th}>Expires on</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const on = r.phone === openPhone;
                    return (
                      <tr key={r.phone} id={rowId(r.phone)} onClick={() => setOpenPhone(on ? null : r.phone)} aria-selected={on}
                        className={`cursor-pointer text-slate-700 ${on ? 'bg-primary-50' : 'hover:bg-slate-50'}`}>
                        <td className={`${td} max-w-[260px]`}>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className={`grid place-items-center w-8 h-8 rounded-lg text-[13px] font-semibold shrink-0 ${tone(r.phone)}`}>{(r.name || '#').charAt(0).toUpperCase()}</span>
                            <div className="min-w-0">
                              <div className="truncate font-medium text-slate-900">{r.name || 'No name'}</div>
                              <div className="text-[11px] text-slate-500 tabular-nums">{r.phone}</div>
                            </div>
                          </div>
                        </td>
                        <td className={td}><StagePill stage={r.stage} daysLeft={r.daysLeft} /></td>
                        {cols.plan && <td className={td}>{r.latestPlan}</td>}
                        {cols.city && <td className={td}>{r.city || <span className="text-slate-300">—</span>}</td>}
                        {cols.plans && <td className={`${td} text-right tabular-nums`}>{r.plans}</td>}
                        {cols.spent && <td className={`${td} text-right tabular-nums font-medium text-slate-900`}>{rupee(r.spent)}</td>}
                        {cols.created && <td className={`${td} text-[12px] text-slate-500`}>{fmtDay(r.firstPurchase)}</td>}
                        {cols.expires && <td className={`${td} text-[12px] ${r.daysLeft <= 0 ? 'text-slate-400' : 'text-slate-600'}`}>{fmtDay(r.expiresAt)}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <SheetFooter page={data.page || 1} perPage={data.perPage || 25} total={data.total || 0} totalPages={data.pages || 1} href={(n) => href({ page: String(n) })} />
        </div>

        {open && (
          <PaidUserPanel key={open.phone} row={open} position={`${index + 1} of ${rows.length}`} onClose={close}
            onPrev={index > 0 ? () => setOpenPhone(rows[index - 1].phone) : null}
            onNext={index < rows.length - 1 ? () => setOpenPhone(rows[index + 1].phone) : null}
            onChanged={() => router.refresh()} />
        )}
      </div>
    </div>
  );
}

function DateRange({ label, from, to, query, onChange }) {
  return (
    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white pl-2.5 pr-1 h-9">
      <span className="text-[12px] text-slate-500 whitespace-nowrap">{label}</span>
      <input type="date" name={from} defaultValue={query[from]} onChange={onChange} aria-label={`${label} from`} className="h-7 w-[120px] rounded border-0 bg-transparent px-1 text-[12px] text-slate-700 outline-none" />
      <span className="text-slate-300">–</span>
      <input type="date" name={to} defaultValue={query[to]} onChange={onChange} aria-label={`${label} to`} className="h-7 w-[120px] rounded border-0 bg-transparent px-1 text-[12px] text-slate-700 outline-none" />
    </div>
  );
}
