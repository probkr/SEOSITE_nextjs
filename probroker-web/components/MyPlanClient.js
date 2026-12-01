'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clientFetch } from '@/lib/api';

// /my-plan: the user's plans (GET /my-subscription), as small cards three to a row:
// balance (total / plan / free), then for each active plan: plan + features, validity, contacts.
// Expired plans are listed below as small cards too.

const LOGIN_HREF = '/auth/login/?next=%2Fmy-plan%2F';
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const rupee = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const Icon = ({ d, className = 'w-5 h-5' }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);
const ICONS = {
  phone: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z',
  crown: 'M5 16L3 6l5.5 4L12 4l3.5 6L21 6l-2 10H5zm0 4h14',
  coin: 'M12 8c-2.21 0-4 .9-4 2s1.79 2 4 2 4 .9 4 2-1.79 2-4 2m0-8c1.48 0 2.77.4 3.46 1M12 8V6m0 10v2m0-2c-1.48 0-2.77-.4-3.46-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  check: 'M5 13l4 4L19 7',
};

// Small balance card.
function Stat({ icon, label, value, hint, tone }) {
  return (
    <div className="bg-white border border-gray-200/80 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-3 shadow-card">
      <span className={`w-9 h-9 sm:w-11 sm:h-11 shrink-0 rounded-xl flex items-center justify-center ${tone}`}><Icon d={icon} /></span>
      <div className="min-w-0 w-full">
        <div className="text-xl sm:text-2xl font-extrabold text-gray-900 leading-none">{value}</div>
        <div className="text-[11px] sm:text-xs font-semibold text-gray-600 mt-1 leading-tight">{label}</div>
        {hint && <div className="hidden sm:block text-[11px] text-gray-400 truncate">{hint}</div>}
      </div>
    </div>
  );
}

// Days-left ring for the validity card.
function Ring({ pct, children }) {
  const R = 30;
  const C = 2 * Math.PI * R;
  return (
    <div className="relative w-20 h-20 shrink-0">
      <svg viewBox="0 0 72 72" className="w-full h-full -rotate-90" aria-hidden="true">
        <circle cx="36" cy="36" r={R} fill="none" stroke="#f3f4f6" strokeWidth="7" />
        <circle cx="36" cy="36" r={R} fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} className="text-primary" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

// One active plan, everything in one card: plan + price, validity, contacts and features.
function ActivePlan({ sub }) {
  const totalDays = Math.max(1, Math.round((new Date(sub.expires_at) - new Date(sub.start_at)) / 86400000));
  const leftPct = Math.max(0, Math.min(100, Math.round((sub.days_left / totalDays) * 100)));
  const usedPct = sub.credits ? Math.round((sub.credits_used / sub.credits) * 100) : 0;
  const soon = sub.days_left <= 7;

  return (
    <div className="bg-white border border-gray-200/80 rounded-2xl overflow-hidden shadow-card flex flex-col">
      {/* Plan */}
      <div className="relative overflow-hidden bg-brand-gradient text-white px-5 pt-5 pb-4">
        <div aria-hidden="true" className="absolute -right-8 -top-10 w-32 h-32 rounded-full bg-white/10" />
        <div className="relative flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 shrink-0 rounded-xl bg-white/15 flex items-center justify-center"><Icon d={ICONS.crown} /></span>
            <div className="min-w-0">
              <h3 className="text-lg font-extrabold text-white leading-tight truncate">{sub.planName}</h3>
              <p className="text-xs text-white/75">{plural(sub.months, 'month')} · {rupee(sub.amount)}</p>
            </div>
          </div>
          <span className="text-[10px] font-bold tracking-wider bg-emerald-400 text-emerald-950 rounded-full px-2.5 py-1 shrink-0">ACTIVE</span>
        </div>
      </div>

      <div className="p-5 flex flex-col gap-4 flex-1">
        {/* Validity */}
        <div className="flex items-center gap-4">
          <Ring pct={leftPct}>
            <span className={`text-xl font-extrabold leading-none ${soon ? 'text-amber-600' : 'text-gray-900'}`}>{sub.days_left}</span>
            <span className="text-[10px] text-gray-500">days left</span>
          </Ring>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs flex-1 min-w-0">
            <span className="text-gray-400">Started</span>
            <span className="text-gray-400">Ends</span>
            <span className="font-semibold text-gray-900">{day(sub.start_at)}</span>
            <span className="font-semibold text-gray-900">{day(sub.expires_at)}</span>
          </div>
        </div>
        {soon && <p className="-mt-1 text-[11px] font-semibold text-amber-700 bg-amber-50 rounded-lg px-3 py-1.5">Ending soon. Renew to keep contacting owners.</p>}

        {/* Contacts */}
        <div className="rounded-xl bg-gray-50 px-4 py-3">
          {sub.legacy ? (
            <p className="text-xs text-gray-500">This plan&apos;s contacts were added to your free coins.</p>
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold text-gray-600">Plan contacts</span>
                <span className="text-[11px] text-gray-400">{sub.credits_used} used</span>
              </div>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-2xl font-extrabold text-gray-900 leading-none">{sub.credits_left}</span>
                <span className="text-xs font-semibold text-gray-400">/ {sub.credits} left</span>
              </div>
              <div className="mt-2 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-primary rounded-full" style={{ width: `${usedPct}%` }} />
              </div>
            </>
          )}
        </div>

        {/* Features */}
        {(sub.features.length > 0 || !sub.legacy) && (
          <div>
            <div className="text-xs font-semibold text-gray-600 mb-1.5">Includes</div>
            <ul className="space-y-1">
              {!sub.legacy && <li className="flex items-start gap-2 text-xs text-gray-700"><Icon d={ICONS.check} className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-600" />{sub.credits} contacts, zero brokerage</li>}
              {sub.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-xs text-gray-700"><Icon d={ICONS.check} className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-600" />{f}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MyPlanClient() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await clientFetch('/my-subscription', { cache: 'no-store' });
        if (res.status === 401) {
          router.replace(LOGIN_HREF);
          return;
        }
        const body = await res.json().catch(() => null);
        if (!res.ok || !body) throw new Error();
        if (alive) setState({ status: 'ready', ...body });
      } catch {
        if (alive) setState({ status: 'error' });
      }
    })();
    return () => { alive = false; };
  }, [router]);

  if (state.status === 'loading') {
    return (
      <div className="space-y-4" aria-hidden="true">
        <div className="grid gap-2.5 sm:gap-4 grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-20 bg-gray-100 rounded-2xl animate-pulse" />)}</div>
        <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-48 bg-gray-100 rounded-2xl animate-pulse" />)}</div>
      </div>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="bg-white border border-gray-200/80 rounded-2xl p-8 text-center">
        <p className="text-gray-700 font-semibold">We couldn’t load your plan.</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-outline mt-4 !py-2">Try again</button>
      </div>
    );
  }

  const { active, history, credits } = state;
  return (
    <div className="space-y-8">
      {/* Balance */}
      <div className="grid gap-2.5 sm:gap-4 grid-cols-3">
        <Stat icon={ICONS.phone} label="Contacts left" value={credits.total} hint="Plan + free coins" tone="bg-primary-50 text-primary" />
        <Stat icon={ICONS.crown} label="From your plan" value={credits.plan} hint={active.length ? `Ends ${day(active[0].expires_at)}` : 'No active plan'} tone="bg-violet-50 text-violet-600" />
        <Stat icon={ICONS.coin} label="Free coins" value={credits.free} hint="Never expire" tone="bg-amber-50 text-amber-600" />
      </div>

      {/* Active plans */}
      {active.length ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-gray-900">Active plan{active.length > 1 ? 's' : ''}</h2>
            <Link href="/plans" className="text-sm font-semibold text-primary hover:underline">Get more contacts →</Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 items-start">
            {active.map((s) => <ActivePlan key={s.id} sub={s} />)}
          </div>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-2xl bg-brand-gradient text-white p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-card">
          <div aria-hidden="true" className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-white/10" />
          <div className="relative">
            <h2 className="text-xl font-extrabold text-white">{history.length ? 'Your plan has ended' : 'Unlock more owner contacts'}</h2>
            <p className="text-sm text-white/80 mt-1">Pick a plan to contact owners directly with zero brokerage.</p>
          </div>
          <Link href="/plans" className="relative inline-flex items-center justify-center h-11 px-6 rounded-xl bg-white text-primary-900 font-bold hover:bg-primary-50 shrink-0">See plans</Link>
        </div>
      )}

      {/* Past plans */}
      {history.length > 0 && (
        <div>
          <h2 className="text-base font-bold text-gray-900 mb-3">Past plans</h2>
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 md:grid-cols-3">
            {history.map((s) => (
              <div key={s.id} className="bg-white border border-gray-200/80 rounded-2xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-gray-900 truncate">{s.planName}</div>
                    <div className="text-xs text-gray-500">{plural(s.months, 'month')} · {rupee(s.amount)}</div>
                  </div>
                  <span className="text-[10px] font-bold tracking-wider text-gray-500 bg-gray-100 rounded-full px-2 py-1">EXPIRED</span>
                </div>
                <div className="mt-3 text-[11px] text-gray-500 flex items-center gap-1.5">
                  <Icon d={ICONS.calendar} className="w-3.5 h-3.5 text-gray-400" />
                  {day(s.start_at)} → {day(s.expires_at)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
