'use client';

import { useRef, useState } from 'react';
import StatCard from './StatCard';
import { CONTROL, nf } from './sheetKit';
import { StagePill, rupee, fmtDay } from './PaidUserPanel';

// /admin/paid-users/dashboard: subscription revenue and customers. Filters (date range, plan, city)
// live in the URL; every number below follows them.

const ACCENT = '#0E8A74'; // dashboard series colour (TrendChart's "listings" teal)
const PRESETS = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['365', '12 months'], ['all', 'All time']];
const istToday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const minusDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);

function Delta({ now, before }) {
  if (!before && !now) return null;
  if (!before) return <span className="text-emerald-700">New this period</span>;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return <span>Same as previous period</span>;
  return <span className={pct > 0 ? 'text-emerald-700' : 'text-red-600'}>{pct > 0 ? '▲' : '▼'} {Math.abs(pct)}% vs previous period</span>;
}

function Card({ title, aside, children, className = '' }) {
  return (
    <section className={`rounded-xl border border-slate-200 bg-white ${className}`}>
      <header className="flex items-center justify-between gap-3 px-4 pt-3.5 pb-2">
        <h3 className="text-[14px] font-semibold text-slate-900">{title}</h3>
        {aside}
      </header>
      <div className="px-4 pb-4">{children}</div>
    </section>
  );
}

// Horizontal bars: one row per group, bar length = revenue share (plans when nothing was paid).
function BarList({ rows, empty, labelOf = (r) => r.key, href }) {
  if (!rows.length) return <p className="py-6 text-center text-[13px] text-slate-500">{empty}</p>;
  const useRevenue = rows.some((r) => r.revenue > 0);
  const max = Math.max(...rows.map((r) => (useRevenue ? r.revenue : r.plans)), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const v = useRevenue ? r.revenue : r.plans;
        const body = (
          <>
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="truncate text-slate-700">{labelOf(r)}</span>
              <span className="shrink-0 tabular-nums"><b className="font-semibold text-slate-900">{rupee(r.revenue)}</b><span className="text-slate-400"> · {nf(r.plans)} plan{r.plans === 1 ? '' : 's'} · {nf(r.users)} user{r.users === 1 ? '' : 's'}</span></span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full" style={{ width: `${Math.max(3, (v / max) * 100)}%`, background: ACCENT }} /></div>
          </>
        );
        return <li key={r.key}>{href ? <a href={href(r)} className="block rounded-md hover:bg-slate-50 -mx-1.5 px-1.5 py-0.5">{body}</a> : body}</li>;
      })}
    </ul>
  );
}

// Single-series column chart with a hover tooltip. Thin rounded columns on a recessive grid.
function RevenueChart({ series, unit, metric }) {
  const [hover, setHover] = useState(null);
  const H = 200; const PAD_L = 44; const PAD_B = 24;
  const vals = series.map((s) => s[metric]);
  const rawMax = Math.max(...vals, 0);
  // Four gridlines at a "nice" step (1, 2 or 5 × 10ⁿ) that reaches the tallest column.
  const nice = (x) => { if (x <= 1) return 1; const e = 10 ** Math.floor(Math.log10(x)); const m = x / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; };
  const max = nice(rawMax / 4) * 4;
  const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);
  const n = series.length;
  const label = (d) => {
    const dt = new Date(`${d}T00:00:00Z`);
    if (unit === 'month') return dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });
    return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  };
  const every = Math.max(1, Math.ceil(n / 8));
  const fmt = (v) => (metric === 'revenue' ? rupee(v) : nf(v));
  return (
    <div className="relative">
      <svg viewBox={`0 0 1000 ${H + PAD_B}`} preserveAspectRatio="none" className="w-full h-[224px]" role="img" aria-label={`${metric === 'revenue' ? 'Revenue' : 'Plans sold'} per ${unit}`}>
        {ticks.map((t) => {
          const y = H - (t / max) * (H - 10);
          return <line key={t} x1={PAD_L} x2={1000} y1={y} y2={y} stroke="#E2E8F0" strokeWidth="1" vectorEffect="non-scaling-stroke" />;
        })}
        {series.map((s, i) => {
          const slot = (1000 - PAD_L) / n;
          const w = Math.max(2, Math.min(28, slot * 0.6));
          const x = PAD_L + slot * i + (slot - w) / 2;
          const h = (s[metric] / max) * (H - 10);
          return (
            <g key={s.date} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={PAD_L + slot * i} y={0} width={slot} height={H} fill={hover === i ? '#F1F5F9' : 'transparent'} />
              {h > 0 && <rect x={x} y={H - h} width={w} height={h} rx={Math.min(4, w / 2)} fill={ACCENT} />}
            </g>
          );
        })}
      </svg>
      {/* Axis labels in HTML so text isn't stretched by the SVG */}
      <div className="pointer-events-none absolute left-0 top-0 h-[200px] w-[44px]">
        {ticks.map((t) => <span key={t} className="absolute right-1.5 -translate-y-1/2 text-[10px] text-slate-400 tabular-nums" style={{ top: `${((H - (t / max) * (H - 10)) / (H + PAD_B)) * 224}px` }}>{metric === 'revenue' ? `₹${nf(t)}` : nf(t)}</span>)}
      </div>
      <div className="pointer-events-none relative h-5 ml-[4.4%]">
        {series.map((s, i) => (i % every === 0 ? <span key={s.date} className="absolute -translate-x-1/2 text-[10px] text-slate-400 whitespace-nowrap" style={{ left: `${((i + 0.5) / n) * 100}%`, top: '-20px' }}>{label(s.date)}</span> : null))}
      </div>
      {hover !== null && series[hover] && (
        <div className="pointer-events-none absolute top-1 z-10 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[12px] text-white shadow-lg"
          style={{ left: `clamp(0px, calc(${4.4 + ((hover + 0.5) / n) * 95.6}% - 70px), calc(100% - 140px))` }}>
          <div className="text-white/60">{unit === 'week' ? `Week of ${label(series[hover].date)}` : label(series[hover].date)}</div>
          <div><b>{rupee(series[hover].revenue)}</b> · {nf(series[hover].plans)} plan{series[hover].plans === 1 ? '' : 's'}</div>
        </div>
      )}
    </div>
  );
}

export default function PaidDashboard({ query, data, error }) {
  const formRef = useRef(null);
  const [metric, setMetric] = useState('revenue');
  const d = data || {};
  const k = d.kpis || {};
  const p = d.previous || {};
  const now = d.now || { stages: {} };
  const rules = d.rules || { expiringDays: 7, graceDays: 7, churnDays: 30 };
  const f = d.filters || { plans: [], cities: [] };
  const today = istToday();

  const keep = { plan: query.plan, city: query.city };
  const presetHref = (v) => {
    const qs = new URLSearchParams(Object.entries(v === 'all' ? { ...keep, range: 'all' } : { ...keep, from: minusDays(today, Number(v) - 1), to: today }).filter(([, x]) => x));
    return `/admin/paid-users/dashboard?${qs}`;
  };
  const activePreset = query.range === 'all' ? 'all'
    : !query.from && !query.to ? '30'
      : (PRESETS.find(([v]) => v !== 'all' && query.to === today && query.from === minusDays(today, Number(v) - 1)) || [])[0];
  const listHref = (extra) => `/admin/paid-users?${new URLSearchParams(Object.entries({ plan: query.plan, city: query.city, ...extra }).filter(([, x]) => x))}`;
  const stageRows = [
    ['active', 'Active', `more than ${rules.expiringDays} days left`],
    ['expiring', 'Expiring soon', `ends within ${rules.expiringDays} days`],
    ['grace', 'Grace period', `ended in the last ${rules.graceDays} days`],
    ['expired', 'Expired', `ended ${rules.graceDays}–${rules.churnDays} days ago`],
    ['churned', 'Churned', `gone over ${rules.churnDays} days`],
  ];
  const stageTotal = stageRows.reduce((t, [s]) => t + (now.stages[s] || 0), 0);

  return (
    <div className="space-y-4">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load the dashboard: {error}</div>}

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 flex flex-wrap items-center gap-2">
        <nav className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-0.5" aria-label="Date range">
          {PRESETS.map(([v, label]) => (
            <a key={v} href={presetHref(v)} aria-current={activePreset === v ? 'true' : undefined}
              className={`rounded-md px-2.5 py-1 text-[12.5px] ${activePreset === v ? 'bg-white text-slate-900 font-medium shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{label}</a>
          ))}
        </nav>
        <form ref={formRef} method="get" action="/admin/paid-users/dashboard" className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white pl-2.5 pr-1 h-9">
            <span className="text-[12px] text-slate-500">From</span>
            <input type="date" name="from" defaultValue={d.range?.from} max={today} onChange={() => formRef.current.requestSubmit()} className="h-7 w-[122px] bg-transparent px-1 text-[12px] text-slate-700 outline-none" />
            <span className="text-slate-300">–</span>
            <input type="date" name="to" defaultValue={d.range?.to} max={today} onChange={() => formRef.current.requestSubmit()} className="h-7 w-[122px] bg-transparent px-1 text-[12px] text-slate-700 outline-none" />
          </div>
          <select name="plan" defaultValue={query.plan} onChange={() => formRef.current.requestSubmit()} className={CONTROL} aria-label="Plan">
            <option value="">All plans</option>
            {f.plans.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <select name="city" defaultValue={query.city} onChange={() => formRef.current.requestSubmit()} className={CONTROL} aria-label="City">
            <option value="">All cities</option>
            {f.cities.map((c) => <option key={c} value={c}>{c}</option>)}
            {f.hasUnknownCity && <option value="unknown">City unknown</option>}
          </select>
        </form>
        {(query.plan || query.city || query.from || query.range) && <a href="/admin/paid-users/dashboard" className="text-[13px] text-slate-500 hover:text-slate-800 px-1">Reset</a>}
        <span className="ml-auto text-[12px] text-slate-500">{fmtDay(d.range?.from)} – {fmtDay(d.range?.to)}</span>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard icon="rupee" label="Revenue" value={rupee(k.revenue)} sub={<Delta now={k.revenue} before={p.revenue} />} />
        <StatCard icon="crown" label="Plans sold" value={nf(k.plans)} sub={<Delta now={k.plans} before={p.plans} />} />
        <StatCard icon="trendUp" label="New customers" value={nf(k.newCustomers)} sub={`${nf(k.renewals)} renewal${k.renewals === 1 ? '' : 's'} · ${nf(k.buyers)} buyer${k.buyers === 1 ? '' : 's'}`} />
        <StatCard icon="dashboard" label="Average order" value={rupee(k.avgOrder)} sub={`${nf(k.months)} month${k.months === 1 ? '' : 's'} sold · ${rupee(k.promoDiscount)} promo discount`} />
      </div>

      {/* Trend + stages */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card title={metric === 'revenue' ? 'Revenue' : 'Plans sold'}
          aside={(
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-[12px]">
              {[['revenue', 'Revenue'], ['plans', 'Plans sold']].map(([v, label]) => (
                <button key={v} type="button" onClick={() => setMetric(v)} aria-pressed={metric === v}
                  className={`rounded-md px-2.5 py-1 ${metric === v ? 'bg-white text-slate-900 font-medium shadow-sm' : 'text-slate-600'}`}>{label}</button>
              ))}
            </div>
          )}>
          <p className="-mt-1 mb-2 text-[12px] text-slate-500">Per {d.range?.unit || 'day'} · hover a column for details</p>
          {d.series?.length ? <RevenueChart series={d.series} unit={d.range.unit} metric={metric} /> : <p className="py-16 text-center text-[13px] text-slate-500">No data.</p>}
        </Card>

        <Card title="Customers right now" aside={<a href="/admin/paid-users" className="text-[12px] text-teal-700 hover:underline">Users list →</a>}>
          <div className="text-[28px] font-semibold text-slate-900 tabular-nums leading-none">{nf(stageTotal)}</div>
          <div className="mt-1 text-[12px] text-slate-500">paying users · {nf(now.running)} running plan{now.running === 1 ? '' : 's'}</div>
          <ul className="mt-4 space-y-1">
            {stageRows.map(([s, , hint]) => (
              <li key={s}>
                <a href={listHref({ stage: s })} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 -mx-2 hover:bg-slate-50">
                  <span className="flex flex-col"><StagePill stage={s} /><span className="mt-0.5 text-[11px] text-slate-400">{hint}</span></span>
                  <span className="text-[16px] font-semibold tabular-nums text-slate-900">{nf(now.stages[s])}</span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* Breakdowns */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="By plan"><BarList rows={d.byPlan || []} empty="No plans sold in this range." href={(r) => listHref({ plan: (f.plans.find((x) => x.name === r.key) || {}).id })} /></Card>
        <Card title="By city" aside={<span className="text-[11px] text-slate-400" title="From the properties the user unlocked contacts for, else their requirement">how?</span>}>
          <BarList rows={d.byCity || []} empty="No sales in this range." href={(r) => listHref({ city: r.key === 'Unknown' ? 'unknown' : r.key })} />
        </Card>
        <Card title="By duration"><BarList rows={d.byMonths || []} empty="No sales in this range." labelOf={(r) => `${r.key} month${r.key === 1 ? '' : 's'}`} /></Card>
      </div>

      {/* People */}
      <div className="grid gap-4 lg:grid-cols-3">
        <PeopleCard title="Expiring soon" hint="Call before the plan ends" people={now.expiringSoon || []} empty={`No plans end in the next ${rules.expiringDays} days.`} more={listHref({ stage: 'expiring' })} />
        <PeopleCard title="Grace period" hint="Plan just ended: win them back" people={now.grace || []} empty="Nobody in the grace period." more={listHref({ stage: 'grace' })} />
        <PeopleCard title="Recent purchases" people={d.recent || []} empty="No purchases in this range." more="/admin/paid-users" recent />
      </div>

      {(d.byPromo || []).length > 0 && (
        <Card title="Promo codes used">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead><tr className="text-left text-[12px] text-slate-500"><th className="py-1.5 font-medium">Code</th><th className="py-1.5 font-medium text-right">Plans</th><th className="py-1.5 font-medium text-right">Users</th><th className="py-1.5 font-medium text-right">Revenue</th></tr></thead>
              <tbody>
                {d.byPromo.map((r) => (
                  <tr key={r.key} className="border-t border-slate-100"><td className="py-1.5 font-mono text-[12px] text-slate-800">{r.key}</td><td className="py-1.5 text-right tabular-nums">{nf(r.plans)}</td><td className="py-1.5 text-right tabular-nums">{nf(r.users)}</td><td className="py-1.5 text-right tabular-nums font-medium text-slate-900">{rupee(r.revenue)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function PeopleCard({ title, hint, people, empty, more, recent }) {
  return (
    <Card title={title} aside={<a href={more} className="text-[12px] text-teal-700 hover:underline">See all →</a>}>
      {hint && <p className="-mt-1 mb-2 text-[12px] text-slate-500">{hint}</p>}
      {people.length === 0 ? <p className="py-6 text-center text-[13px] text-slate-500">{empty}</p> : (
        <ul className="divide-y divide-slate-100">
          {people.map((x, i) => (
            <li key={`${x.phone}-${i}`} className="flex items-center gap-3 py-2">
              <span className="grid place-items-center w-8 h-8 rounded-lg bg-primary-50 text-primary-700 text-[13px] font-semibold shrink-0">{(x.name || '#').charAt(0).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium text-slate-900">{x.name || 'No name'}</div>
                <div className="truncate text-[11px] text-slate-500"><a href={`tel:${x.phone}`} className="hover:underline tabular-nums">{x.phone}</a> · {x.planName}{x.city ? ` · ${x.city}` : ''}</div>
              </div>
              <div className="text-right shrink-0">
                {recent
                  ? <><div className="text-[13px] font-semibold tabular-nums text-slate-900">{rupee(x.amount)}</div><div className="text-[11px] text-slate-400">{fmtDay(x.startAt)}</div></>
                  : <div className={`text-[12px] tabular-nums ${x.daysLeft > 0 ? 'text-amber-700' : 'text-slate-500'}`}>{x.daysLeft > 0 ? `${x.daysLeft}d left` : `${-x.daysLeft}d ago`}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
