'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { SPIN_WIN_EVENT, clearSpinWin, readSpinWin } from '@/lib/spinWin';
import SpinOffer from './SpinOffer';
import PlansFaq from './PlansFaq';

// /plans: the month-wise subscription plans set up in Admin > Subscription (same across India).
// "Continue with <plan>" links to /plans/checkout?price=<id> (Review & Pay page, CheckoutClient).

const rupee = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

function Check({ className = '' }) {
  return (
    <svg className={`w-4 h-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

function FeatureRow({ feature }) {
  const [open, setOpen] = useState(false);
  const hasPoints = feature.points?.length > 0;
  return (
    <li>
      <button
        type="button"
        onClick={() => hasPoints && setOpen((v) => !v)}
        aria-expanded={hasPoints ? open : undefined}
        className={`w-full flex items-start gap-3 text-left py-2 ${hasPoints ? 'cursor-pointer' : 'cursor-default'}`}
      >
        <Check className="mt-0.5 text-white" />
        <span className="flex-1 text-sm text-white/90 leading-snug">{feature.title}</span>
        {hasPoints && (
          <svg className={`w-4 h-4 mt-0.5 text-white/60 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </button>
      {open && (
        <ul className="pl-7 pb-2 space-y-2">
          {feature.points.map((p, i) => (
            <li key={i} className="text-[13px] text-white/60 leading-relaxed flex gap-2"><span>•</span>{p}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

function PlanCard({ plan, price }) {
  const offPct = price.mrp > price.price ? Math.round((1 - price.price / price.mrp) * 100) : 0;
  const popular = plan.is_popular;
  const perMonth = price.duration_value > 1 ? Math.round(price.price / price.duration_value) : 0;

  return (
    <div
      className={`relative flex flex-col rounded-2xl border p-6 transition-transform hover:-translate-y-1 ${
        popular ? 'border-primary/60 bg-gradient-to-b from-white/[0.07] to-primary/10 shadow-[0_0_40px_-10px] shadow-primary/40' : 'border-white/10 bg-white/[0.04]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-lg font-bold text-white/80">{plan.name}</h3>
        {popular && <span className="text-xs font-bold bg-white/10 text-white rounded-md px-2.5 py-1 border border-white/10">Popular</span>}
      </div>
      {plan.tagline && <p className="text-xs text-white/50 mt-0.5">{plan.tagline}</p>}

      <div className="mt-2 flex items-baseline gap-2 flex-wrap">
        <span className="text-3xl font-extrabold text-white font-heading">{rupee(price.price)}</span>
        {offPct > 0 && <span className="text-sm text-white/40 line-through">{rupee(price.mrp)}</span>}
        {offPct > 0 && <span className="text-[11px] font-bold text-emerald-300 bg-emerald-400/10 rounded px-1.5 py-0.5">{offPct}% OFF</span>}
      </div>
      <p className="text-xs text-white/50 mt-1">for {price.label}{perMonth ? ` · ${rupee(perMonth)}/month` : ''}</p>

      <Link
        href={`/plans/checkout?price=${encodeURIComponent(price.id)}`}
        className={`mt-5 h-12 rounded-lg text-sm font-bold transition-colors flex items-center justify-center ${
          popular ? 'bg-primary hover:bg-primary-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
        }`}
      >
        Continue with {plan.name}
      </Link>

      <ul className="mt-6 pt-4 border-t border-white/10">
        <li className="flex items-start gap-3 py-2">
          <Check className="mt-0.5 text-white" />
          <span className="text-sm text-white/90 leading-snug"><b>{price.credits}</b> contacts with zero brokerage</span>
        </li>
        {plan.features.map((f) => <FeatureRow key={f.id} feature={f} />)}
      </ul>
    </div>
  );
}

export default function PlansClient({ plans }) {

  // Month tabs: every month count any plan is sold for, shortest first.
  const durations = useMemo(() => {
    const set = new Set();
    plans.forEach((p) => p.pricing.forEach((pr) => set.add(pr.duration_value)));
    return [...set].sort((a, b) => a - b);
  }, [plans]);
  const [picked, setPicked] = useState(null);
  // A coupon won in "Spin & Win" (SpinOffer): shown as a banner, applied at checkout.
  const [spinWin, setSpinWin] = useState(null);
  useEffect(() => {
    setSpinWin(readSpinWin());
    const onWin = (e) => setSpinWin(e.detail);
    window.addEventListener(SPIN_WIN_EVENT, onWin);
    return () => window.removeEventListener(SPIN_WIN_EVENT, onWin);
  }, []);
  const duration = durations.includes(picked) ? picked : durations[durations.length - 1];

  const shown = plans
    .map((plan) => ({ plan, price: plan.pricing.find((pr) => pr.duration_value === duration) }))
    .filter((x) => x.price);

  return (
    <div className="relative bg-primary-900 text-white overflow-hidden -mb-16 pb-8">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 -right-40 w-[520px] h-[520px] rounded-full bg-primary/20 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 -left-40 w-[420px] h-[420px] rounded-full bg-primary/10 blur-3xl" />

      <div className="container-px relative py-12 md:py-16">
        <div className="text-center max-w-2xl mx-auto">
          <h1 className="text-3xl md:text-4xl font-extrabold font-heading tracking-tight text-white">Find your home faster</h1>
          <p className="mt-2 text-white/60">Contact owners directly with zero brokerage. Pick the plan that fits your search.</p>
        </div>

        {spinWin && (
          <div className="mt-6 mx-auto max-w-xl rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3 text-center text-sm text-emerald-200">
            🎉 You won <b className="text-white">{spinWin.percent}% OFF</b> · coupon <b className="text-white tracking-wide">{spinWin.code}</b> is applied automatically at checkout.
            <button type="button" onClick={clearSpinWin} className="ml-2 text-xs font-bold text-red-300 hover:text-red-200 underline">Remove</button>
          </div>
        )}

        {/* Month tabs */}
        {durations.length > 1 && (
          <div className="mt-8 flex justify-center">
            <div role="tablist" className="inline-flex flex-wrap justify-center rounded-full border border-white/15 p-1 bg-white/5">
              {durations.map((d) => (
                <button
                  key={d}
                  type="button"
                  role="tab"
                  aria-selected={d === duration}
                  onClick={() => setPicked(d)}
                  className={`px-5 md:px-7 py-2 rounded-full text-sm font-semibold transition-colors ${d === duration ? 'bg-white text-gray-900' : 'text-white/60 hover:text-white'}`}
                >
                  {d} {d === 1 ? 'month' : 'months'}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8">
          {shown.length ? (
            <div className={`grid gap-5 mx-auto ${shown.length === 1 ? 'max-w-sm' : shown.length === 2 ? 'md:grid-cols-2 max-w-3xl' : 'md:grid-cols-2 lg:grid-cols-3 max-w-5xl'}`}>
              {shown.map(({ plan, price }) => (
                <PlanCard key={plan.id} plan={plan} price={price} />
              ))}
            </div>
          ) : (
            <div className="max-w-md mx-auto text-center rounded-2xl border border-white/10 bg-white/[0.04] p-8">
              <p className="text-white/70">No plans are available right now.</p>
              <Link href="/contact/" className="inline-block mt-4 text-sm font-semibold text-primary-300 hover:underline">Talk to our team →</Link>
            </div>
          )}
        </div>

        <p className="text-center text-xs text-white/40 mt-8">
          Have a coupon? Apply it at checkout. Credits are used only when you open a new owner&apos;s number. <Link href="/terms/" className="underline hover:text-white/70">Terms apply</Link>.
        </p>

        <PlansFaq />
      </div>
      <SpinOffer />
    </div>
  );
}
