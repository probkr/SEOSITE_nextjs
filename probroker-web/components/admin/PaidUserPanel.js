'use client';

import { useEffect, useState } from 'react';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';

// Right-side details card for one paying user: profile header, totals, and every plan they bought
// as a document you page through (Plan 1 of N) with prices, dates, contacts and Razorpay ids.

export const rupee = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

const STAGES = {
  active: ['Active', 'bg-emerald-50 text-emerald-700 ring-emerald-600/20'],
  expiring: ['Expiring soon', 'bg-amber-50 text-amber-800 ring-amber-600/25'],
  grace: ['Grace period', 'bg-orange-50 text-orange-700 ring-orange-600/20'],
  expired: ['Expired', 'bg-slate-100 text-slate-600 ring-slate-500/20'],
  churned: ['Churned', 'bg-rose-50 text-rose-700 ring-rose-600/20'],
};

export function StagePill({ stage, daysLeft }) {
  const [label, cls] = STAGES[stage] || STAGES.expired;
  const sub = daysLeft > 0 ? `${daysLeft}d left` : daysLeft === 0 ? 'today' : `${-daysLeft}d ago`;
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap ${cls}`}>{label}</span>
      {daysLeft !== undefined && <span className="text-[11px] text-slate-400 tabular-nums">{sub}</span>}
    </span>
  );
}

const Ico = {
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  calendar: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  wallet: 'M4 7h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 7l11-3v3M16 13h1',
};
function Glyph({ d, className = 'w-4 h-4' }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

function HeadInfo({ icon, label, children }) {
  return (
    <div className="flex items-center gap-1.5 min-w-0 text-[11.5px] leading-5" title={label}>
      <Glyph d={Ico[icon]} className="w-3 h-3 shrink-0 text-white/60" />
      <span className="sr-only">{label}: </span>
      <span className="truncate font-medium text-white">{children}</span>
    </div>
  );
}

function Box({ label, value, tone = 'text-slate-900' }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-1.5 py-1.5 text-center min-w-0">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 leading-tight">{label}</div>
      <div className={`mt-0.5 truncate text-[13px] font-bold tabular-nums ${tone}`} title={String(value)}>{value}</div>
    </div>
  );
}

const navBtn = 'grid place-items-center w-7 h-7 rounded-full bg-white/15 text-white hover:bg-white/25 disabled:opacity-30 disabled:hover:bg-white/15';

export default function PaidUserPanel({ row, position, onClose, onPrev, onNext, onChanged }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('plans');
  const [doc, setDoc] = useState(0);

  async function load() {
    try {
      setData(await clientFetchJson(`/admin/paid-users/user/${encodeURIComponent(row.phone)}`));
    } catch (e) {
      setErr(e.message);
    }
  }
  useEffect(() => { load(); }, [row.phone]); // eslint-disable-line react-hooks/exhaustive-deps

  const user = data?.user;
  const plans = data?.plans || [];
  const p = plans[doc];

  const name = user?.name || row.name || 'No name';
  return (
    <>
      <div className="fixed inset-0 z-[55] bg-slate-900/30 xl:hidden" onClick={onClose} />
      <aside aria-label={`Paid user: ${name}`}
        className="fixed inset-y-0 right-0 z-[60] w-full max-w-md bg-slate-50 shadow-2xl flex flex-col animate-fade-in
                   xl:inset-auto xl:z-auto xl:sticky xl:top-20 xl:w-[380px] 2xl:w-[420px] xl:max-w-none xl:shrink-0 xl:h-[calc(100vh-7rem)] xl:rounded-2xl xl:border xl:border-slate-200 xl:shadow-none overflow-hidden">
        {/* Header */}
        {/* Compact header: identity + nav on one line, contact facts as small rows */}
        <header className="shrink-0 bg-brand-gradient px-3.5 pt-3 pb-2.5 text-white">
          <div className="flex items-center gap-2.5">
            <span className="grid place-items-center w-9 h-9 rounded-xl bg-white/20 ring-1 ring-white/40 text-[15px] font-bold shrink-0">{name.charAt(0).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-[14px] font-bold leading-tight text-white">{name}</h3>
              <div className="mt-0.5 flex items-center gap-1 overflow-hidden">
                <span className="inline-flex items-center gap-0.5 rounded bg-white/15 px-1 text-[10px] font-semibold leading-4 whitespace-nowrap"><AdminIcon name="crown" className="w-2.5 h-2.5" />{row.latestPlan}</span>
                <span className="rounded bg-white px-1 text-[10px] font-semibold leading-4 text-primary-700 whitespace-nowrap">{(STAGES[row.stage] || STAGES.expired)[0]}</span>
                {user?.blocked && <span className="rounded bg-red-500 px-1 text-[10px] font-semibold leading-4">Blocked</span>}
                <span className="text-[10px] text-white/50 tabular-nums whitespace-nowrap">· {position}</span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button type="button" onClick={onPrev || undefined} disabled={!onPrev} aria-label="Previous user (↑)" className={navBtn}><AdminIcon name="chevronDown" className="w-3.5 h-3.5 rotate-180" /></button>
              <button type="button" onClick={onNext || undefined} disabled={!onNext} aria-label="Next user (↓)" className={navBtn}><AdminIcon name="chevronDown" className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={onClose} aria-label="Close (Esc)" className={navBtn}><AdminIcon name="close" className="w-3.5 h-3.5" /></button>
            </div>
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg bg-white/10 px-2.5 py-1.5">
            <HeadInfo icon="phone" label="Mobile"><a href={`tel:${row.phone}`} className="hover:underline tabular-nums">{row.phone}</a></HeadInfo>
            <HeadInfo icon="calendar" label="Joined">{fmtDay(user?.joinedAt || row.joinedAt)}</HeadInfo>
            <HeadInfo icon="mail" label="Email">{user?.email ? <a href={`mailto:${user.email}`} className="hover:underline" title={user.email}>{user.email}</a> : <span className="text-white/50">Not given</span>}</HeadInfo>
            <HeadInfo icon="clock" label="Last login">{user?.lastLogin ? fmtDay(user.lastLogin) : '—'}</HeadInfo>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          {err && <div className="m-4 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">Could not load details: {err}</div>}
          {!data && !err && <div className="p-6 text-center text-[13px] text-slate-500">Loading…</div>}

          {data && (
            <div className="p-3 space-y-3">
              {/* Totals: one compact strip */}
              <div className="grid grid-cols-4 divide-x divide-slate-100 rounded-lg border border-slate-200 bg-white py-1.5 text-center">
                {[['Plans', nf(data.summary.plans)], ['Months', nf(data.summary.months)], ['Paid', rupee(data.summary.spent)], ['Contacts', nf(data.summary.creditsLeft)]].map(([k, v]) => (
                  <div key={k} className="min-w-0 px-1">
                    <div className="truncate text-[13px] font-bold tabular-nums text-slate-900">{v}</div>
                    <div className="text-[10px] uppercase tracking-wide text-slate-400">{k}</div>
                  </div>
                ))}
              </div>

              {/* Tabs */}
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5">
                {[['plans', `Paid plans (${plans.length})`, 'card'], ['wallet', 'Wallet & usage', 'wallet']].map(([v, label, icon]) => (
                  <button key={v} type="button" onClick={() => setTab(v)} aria-pressed={tab === v}
                    className={`inline-flex items-center justify-center gap-1.5 h-7 rounded-md text-[11px] font-semibold ${tab === v ? 'bg-primary text-white shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                    <Glyph d={Ico[icon]} className="w-3.5 h-3.5" /> {label}
                  </button>
                ))}
              </div>

              {tab === 'plans' && p && (
                <div className="space-y-2">
                  {/* Plan card */}
                  <div className="relative overflow-hidden rounded-lg bg-gradient-to-br from-primary-600 via-primary to-primary-400 px-3 py-2 text-white shadow-sm">
                    <span className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-white/10" aria-hidden="true" />
                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-white/80">{p.planName}{p.legacy ? ' · old plan' : ''} · <span className="normal-case tracking-normal font-mono" title={p.orderId}>#{p.orderId ? p.orderId.slice(0, 8).toUpperCase() : 'N/A'}</span></div>
                        <div className="text-[20px] font-extrabold leading-tight tabular-nums">{rupee(p.amount)}</div>
                      </div>
                      <div className="text-right text-[10.5px] font-semibold leading-4 text-white/90 shrink-0">
                        <div>{p.status === 'active' ? `${p.days_left} day${p.days_left === 1 ? '' : 's'} left` : p.ended_early ? 'Ended by admin' : 'Ended'}</div>
                        <div className="text-white/70">{fmtDay(p.start_at)}</div>
                      </div>
                    </div>
                  </div>

                  {/* Details: one compact list */}
                  <dl className="grid grid-cols-2 gap-x-4 rounded-lg border border-slate-200 bg-white px-3 py-1 text-[12px]">
                    {[
                      ['Original', rupee(p.original)],
                      ['Discount', p.discount ? `-${rupee(p.discount)}` : '₹0', p.discount ? 'text-red-500' : ''],
                      ['Paid', rupee(p.amount)],
                      ['Months', p.months],
                      ['Starts', fmtDay(p.start_at)],
                      ['Expires', fmtDay(p.expires_at)],
                      ['Promo', p.promoCode ? `${p.promoCode}${p.promoPercent ? ` (${p.promoPercent}%)` : ''}` : 'None'],
                      ['Status', p.status === 'active' ? 'Active' : 'Ended'],
                    ].map(([k, v, cls]) => (
                      <div key={k} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 min-w-0">
                        <dt className="text-slate-500">{k}</dt>
                        <dd className={`truncate font-semibold tabular-nums ${cls || 'text-slate-900'}`} title={String(v)}>{v}</dd>
                      </div>
                    ))}
                  </dl>

                  {/* Contacts */}
                  <div className="rounded-lg border border-slate-200 bg-white px-3 py-1.5">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="text-slate-500">Contacts</span>
                      <span className="tabular-nums text-slate-600"><b className="text-slate-900">{nf(p.credits_used)}</b> used of {nf(p.credits)} · {nf(p.credits_left)} left</span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${p.credits ? Math.min(100, (p.credits_used / p.credits) * 100) : 0}%` }} />
                    </div>
                    {p.features?.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {p.features.map((x) => <span key={x} className="inline-flex items-center gap-0.5 rounded bg-primary-50 px-1.5 text-[10.5px] leading-5 text-primary-700"><AdminIcon name="check" className="w-2.5 h-2.5" strokeWidth={2.5} />{x}</span>)}
                      </div>
                    )}
                  </div>

                  {/* Razorpay */}
                  <dl className="rounded-lg border border-slate-200 bg-white px-3 py-0.5 text-[11.5px]">
                    {[['Razorpay order', p.razorpayOrderId], ['Payment', p.razorpayPaymentId], ['Paid at', fmtDateTime(p.start_at)]].map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between gap-3 py-1 border-b last:border-0 border-slate-100">
                        <dt className="text-slate-500">{k}</dt>
                        <dd className="truncate font-mono text-[11px] font-semibold text-slate-800" title={v || ''}>{v || 'N/A'}</dd>
                      </div>
                    ))}
                  </dl>

                  {/* Pager */}
                  <div className="flex items-center justify-between">
                    <button type="button" onClick={() => setDoc((d) => d - 1)} disabled={doc === 0} aria-label="Previous plan"
                      className="grid place-items-center w-7 h-7 rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 disabled:opacity-40">‹</button>
                    <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-700">Plan {doc + 1} of {plans.length}</span>
                    <button type="button" onClick={() => setDoc((d) => d + 1)} disabled={doc >= plans.length - 1} aria-label="Next plan"
                      className="grid place-items-center w-7 h-7 rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 disabled:opacity-40">›</button>
                  </div>
                </div>
              )}

              {tab === 'wallet' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <Box label="Plan contacts left" value={nf(data.summary.creditsLeft)} />
                    <Box label="Free coins" value={nf(user.freeCredits)} />
                    <Box label="Contacts unlocked" value={nf(user.unlocked)} />
                    <Box label="Saved with offers" value={rupee(data.summary.saved)} tone="text-emerald-700" />
                  </div>
                  <div>
                    <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">All purchases</div>
                    <ul className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
                      {plans.map((x, i) => (
                        <li key={x.id}>
                          <button type="button" onClick={() => { setDoc(i); setTab('plans'); }} className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50">
                            <div className="min-w-0 flex-1">
                              <div className="text-[13px] font-semibold text-slate-900">{x.planName} · {x.months} month{x.months === 1 ? '' : 's'}</div>
                              <div className="text-[11px] text-slate-500">{fmtDay(x.start_at)} → {fmtDay(x.expires_at)}</div>
                            </div>
                            <div className="text-right">
                              <div className="text-[13px] font-bold tabular-nums text-slate-900">{rupee(x.amount)}</div>
                              <div className={`text-[11px] ${x.status === 'active' ? 'text-emerald-700' : 'text-slate-400'}`}>{x.status === 'active' ? `${x.days_left}d left` : 'Ended'}</div>
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}

function nf(n) { return Number(n || 0).toLocaleString('en-IN'); }
