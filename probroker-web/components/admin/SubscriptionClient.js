'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import Badge from '@/components/admin/Badge';
import { OFFER_EMPTY, OfferForm, OfferPopupCard } from '@/components/admin/OfferPopupAdmin';

// Admin > Subscription: five sections (Plans, Features, Pricing, Promo Codes, Offer Popups), each a
// grid of cards with an Add button. Add and Edit open the same popup form. Saved data shows on /plans.

const TABS = [
  { key: 'plans', label: 'Plans', icon: '💎', hint: 'Plan name, code and features' },
  { key: 'features', label: 'Features', icon: '✨', hint: 'Benefits a plan can include' },
  { key: 'pricing', label: 'Pricing', icon: '💰', hint: 'Price, duration and contact credits' },
  { key: 'promos', label: 'Promo Codes', icon: '🏷️', hint: 'Discount codes for plans' },
  { key: 'offers', label: 'Offer Popups', icon: '🎁', hint: '"Just for you" popup at checkout' },
];

const EMPTY = {
  plans: { id: '', name: '', code: '', tagline: '', features: [], is_popular: false, sort_order: 0, is_active: true },
  features: { id: '', title: '', points: '', sort_order: 0, is_active: true },
  pricing: { id: '', planId: '', duration_value: 1, duration_unit: 'months', price: '', mrp: '', credits: '', is_active: true },
  promos: { id: '', code: '', discount_percent: '', plans: [], show_in_list: false, is_active: true },
  offers: OFFER_EMPTY,
};

const input = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary';
const label = 'block text-xs font-semibold text-gray-700 mb-1';
const rupee = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const durationLabel = (p) => `${p.duration_value} ${p.duration_unit === 'days' ? 'day' : 'month'}${p.duration_value === 1 ? '' : 's'}`;

// ---------- small building blocks ----------

function Modal({ title, onClose, wide = false, children }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center p-4 overflow-y-auto" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" className={`bg-white rounded-xl shadow-2xl w-full my-8 ${wide ? 'max-w-5xl' : 'max-w-2xl'}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h3 className="font-bold text-gray-900">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Checkbox grid with search and Select all / Clear, for features and plans.
function CheckList({ items, selected, onChange, emptyText, searchable = false, columns = 'sm:grid-cols-3' }) {
  const [q, setQ] = useState('');
  const shown = q ? items.filter((i) => i.label.toLowerCase().includes(q.toLowerCase())) : items;
  const toggle = (id) => onChange(selected.includes(id) ? selected.filter((v) => v !== id) : [...selected, id]);

  if (!items.length) return <p className="text-xs text-gray-400 border border-dashed border-gray-200 rounded-lg p-3">{emptyText}</p>;
  return (
    <div className="border border-gray-200 rounded-lg">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-gray-100 bg-gray-50 rounded-t-lg">
        {searchable && <input className="flex-1 min-w-0 bg-white border border-gray-200 rounded-md px-2 py-1 text-xs" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} />}
        <span className="text-[11px] text-gray-500 ml-auto whitespace-nowrap">{selected.length} selected</span>
        <button type="button" onClick={() => onChange([...new Set([...selected, ...shown.map((i) => i.id)])])} className="text-[11px] font-semibold text-primary hover:underline">Select all</button>
        <button type="button" onClick={() => onChange([])} className="text-[11px] font-semibold text-gray-500 hover:underline">Clear</button>
      </div>
      <div className={`grid grid-cols-1 ${columns} gap-1 p-2 max-h-56 overflow-y-auto`}>
        {shown.map((i) => (
          <label key={i.id} className={`flex items-start gap-2 text-sm rounded-md px-2 py-1.5 cursor-pointer ${selected.includes(i.id) ? 'bg-primary-50 text-gray-900' : 'hover:bg-gray-50 text-gray-700'}`}>
            <input type="checkbox" className="mt-0.5 accent-primary" checked={selected.includes(i.id)} onChange={() => toggle(i.id)} />
            <span className="min-w-0">{i.label}{i.sub && <span className="block text-[11px] text-gray-400">{i.sub}</span>}</span>
          </label>
        ))}
        {!shown.length && <p className="text-xs text-gray-400 p-2">No match</p>}
      </div>
    </div>
  );
}

function Chips({ items, empty, max = 4 }) {
  if (!items.length) return <span className="text-xs text-gray-400">{empty}</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {items.slice(0, max).map((t) => <span key={t} className="text-[11px] bg-gray-100 text-gray-700 rounded-full px-2 py-0.5">{t}</span>)}
      {items.length > max && <span className="text-[11px] text-gray-500 px-1 py-0.5">+{items.length - max} more</span>}
    </div>
  );
}

function ActiveSwitch({ checked, onChange, text = 'Active' }) {
  return (
    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative w-10 h-6 rounded-full transition-colors ${checked ? 'bg-emerald-500' : 'bg-gray-300'}`}>
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </button>
      <span className="text-sm text-gray-700">{checked ? text : 'Inactive'}</span>
    </label>
  );
}

function CardActions({ item, busy, onEdit, onToggle, onDelete }) {
  return (
    <div className="flex items-center gap-1.5 pt-3 mt-auto border-t border-gray-100">
      <button type="button" disabled={busy} onClick={onEdit} className="flex-1 text-xs font-semibold rounded-md px-2.5 py-1.5 border border-gray-200 hover:border-primary hover:text-primary">✎ Edit</button>
      <button type="button" disabled={busy} onClick={onToggle} className={`flex-1 text-xs font-semibold rounded-md px-2.5 py-1.5 ${item.is_active ? 'border border-gray-200 text-gray-600 hover:bg-gray-50' : 'bg-emerald-600 text-white hover:bg-emerald-700'}`}>
        {item.is_active ? 'Deactivate' : 'Activate'}
      </button>
      <button type="button" disabled={busy} onClick={onDelete} aria-label="Delete" title="Delete" className="rounded-md px-2.5 py-1.5 bg-red-50 text-red-600 hover:bg-red-100">
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.87 12.14A2 2 0 0116.14 21H7.86a2 2 0 01-1.99-1.86L5 7m5 4v6m4-6v6M4 7h16M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" /></svg>
      </button>
    </div>
  );
}

// Plans and promo codes are pan-India (not limited by city).
const AllIndia = () => <p className="text-[11px] text-gray-500">✓ Available across India</p>;

const statusBadge = (item) => (item.is_active ? <Badge color="green">Active</Badge> : <Badge color="gray">Inactive</Badge>);

function EmptyState({ icon, text, onAdd, addLabel }) {
  return (
    <div className="bg-white rounded-xl border-2 border-dashed border-gray-200 py-14 text-center">
      <div className="text-4xl mb-2">{icon}</div>
      <p className="text-sm text-gray-500 mb-4">{text}</p>
      {onAdd && <button type="button" onClick={onAdd} className="bg-btn hover:bg-btn-hover text-white rounded-lg px-4 py-2 text-sm font-semibold">+ {addLabel}</button>}
    </div>
  );
}

// ---------- forms (inside the popup) ----------

function PlanForm({ form, set, data }) {
  const featureItems = data.features.map((f) => ({ id: f.id, label: f.title, sub: f.is_active ? '' : 'Inactive' }));
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={label}>Plan name *</label>
          <input className={input} maxLength={60} placeholder="Connect+" value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div>
          <label className={label}>Code * <span className="font-normal text-gray-400">(unique identity)</span></label>
          <input className={`${input} uppercase font-mono`} maxLength={30} placeholder="CONNECT_PLUS" value={form.code} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s+/g, '_') })} />
        </div>
      </div>
      <div>
        <label className={label}>Short line <span className="font-normal text-gray-400">(optional, shown under the name)</span></label>
        <input className={input} maxLength={120} placeholder="Best for families searching across the city" value={form.tagline} onChange={(e) => set({ tagline: e.target.value })} />
      </div>
      <div>
        <label className={label}>Features</label>
        <CheckList items={featureItems} selected={form.features} onChange={(features) => set({ features })} emptyText="No features yet. Add them in the Features tab first." columns="sm:grid-cols-2" />
        <p className="text-[11px] text-gray-400 mt-1">Features show on the plan card in the order you tick them.</p>
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <div className="w-28">
          <label className={label}>Sort order</label>
          <input type="number" className={input} value={form.sort_order} onChange={(e) => set({ sort_order: e.target.value })} />
        </div>
        <label className="flex items-center gap-2 text-sm self-end pb-2 cursor-pointer">
          <input type="checkbox" className="accent-primary" checked={form.is_popular} onChange={(e) => set({ is_popular: e.target.checked })} />
          Mark as <Badge color="orange">Popular</Badge>
        </label>
        <div className="self-end pb-1.5"><ActiveSwitch checked={form.is_active} onChange={(is_active) => set({ is_active })} /></div>
      </div>
    </>
  );
}

function FeatureForm({ form, set }) {
  return (
    <>
      <div>
        <label className={label}>Feature name *</label>
        <input className={input} maxLength={80} placeholder="Verified Properties" value={form.title} onChange={(e) => set({ title: e.target.value })} />
      </div>
      <div>
        <label className={label}>Description points <span className="font-normal text-gray-400">(one point per line, shown when a visitor opens the feature)</span></label>
        <textarea className={input} rows={5} placeholder={'Every listing is checked by our team\nNo fake or duplicate properties'} value={form.points} onChange={(e) => set({ points: e.target.value })} />
      </div>
      <div className="flex flex-wrap items-center gap-6">
        <div className="w-28">
          <label className={label}>Sort order</label>
          <input type="number" className={input} value={form.sort_order} onChange={(e) => set({ sort_order: e.target.value })} />
        </div>
        <div className="self-end pb-1.5"><ActiveSwitch checked={form.is_active} onChange={(is_active) => set({ is_active })} /></div>
      </div>
    </>
  );
}

function PricingForm({ form, set, data }) {
  const off = form.mrp && Number(form.mrp) > Number(form.price) ? Math.round((1 - Number(form.price) / Number(form.mrp)) * 100) : 0;
  return (
    <>
      <div>
        <label className={label}>Plan *</label>
        <select className={input} value={form.planId} onChange={(e) => set({ planId: e.target.value })}>
          <option value="">Select a plan…</option>
          {data.plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code}){p.is_active ? '' : ' – inactive'}</option>)}
        </select>
      </div>
      <div>
        <label className={label}>Duration (months) *</label>
        <div className="flex flex-wrap gap-2">
          {[1, 3, 6, 12].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => set({ duration_value: m })}
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold border ${Number(form.duration_value) === m ? 'bg-primary text-white border-primary' : 'border-gray-200 text-gray-700 hover:border-primary'}`}
            >
              {m} {m === 1 ? 'month' : 'months'}
            </button>
          ))}
          <div className="relative w-32">
            <input type="number" min={1} max={60} className={`${input} pr-16`} value={form.duration_value} onChange={(e) => set({ duration_value: e.target.value })} aria-label="Months" />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">months</span>
          </div>
        </div>
        {form.duration_unit === 'days' && <p className="text-[11px] text-amber-700 mt-1">This old price was saved in days. Saving it now stores it in months.</p>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className={label}>Price (₹) *</label>
          <input type="number" min={0} className={input} placeholder="1439" value={form.price} onChange={(e) => set({ price: e.target.value })} />
        </div>
        <div>
          <label className={label}>Original price (₹) <span className="font-normal text-gray-400">optional</span></label>
          <input type="number" min={0} className={input} placeholder="2398" value={form.mrp} onChange={(e) => set({ mrp: e.target.value })} />
        </div>
        <div>
          <label className={label}>Contact credits *</label>
          <input type="number" min={0} className={input} placeholder="25" value={form.credits} onChange={(e) => set({ credits: e.target.value })} />
        </div>
      </div>
      {form.price !== '' && (
        <div className="bg-gray-50 rounded-lg px-4 py-3 text-sm flex items-baseline gap-2 flex-wrap">
          <span className="text-gray-500">Preview:</span>
          <span className="text-xl font-bold text-gray-900">{rupee(form.price)}</span>
          {off > 0 && <span className="text-gray-400 line-through">{rupee(form.mrp)}</span>}
          {off > 0 && <Badge color="green">{off}% off</Badge>}
          <span className="text-gray-500">· {form.duration_value || 0} {Number(form.duration_value) === 1 ? 'month' : 'months'} · {form.credits || 0} credits</span>
        </div>
      )}
      <ActiveSwitch checked={form.is_active} onChange={(is_active) => set({ is_active })} />
    </>
  );
}

function PromoForm({ form, set, data }) {
  const planItems = data.plans.map((p) => ({ id: p.id, label: p.name, sub: p.code }));
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={label}>Promo code *</label>
          <input className={`${input} uppercase font-mono tracking-wider`} maxLength={30} placeholder="WELCOME20" value={form.code} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/\s+/g, '_') })} />
        </div>
        <div>
          <label className={label}>Discount (%) *</label>
          <div className="relative">
            <input type="number" min={1} max={100} className={`${input} pr-8`} placeholder="20" value={form.discount_percent} onChange={(e) => set({ discount_percent: e.target.value })} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-400">%</span>
          </div>
        </div>
      </div>
      <div>
        <label className={label}>Discount status</label>
        <div className="inline-flex rounded-lg border border-gray-200 p-1 bg-gray-50">
          <button type="button" onClick={() => set({ is_active: true })} className={`px-4 py-1.5 rounded-md text-sm font-semibold ${form.is_active ? 'bg-emerald-600 text-white shadow' : 'text-gray-500'}`}>Active</button>
          <button type="button" onClick={() => set({ is_active: false })} className={`px-4 py-1.5 rounded-md text-sm font-semibold ${!form.is_active ? 'bg-gray-700 text-white shadow' : 'text-gray-500'}`}>Inactive</button>
        </div>
      </div>
      <div>
        <label className={label}>Plans <span className="font-normal text-gray-400">(none selected = works on all plans)</span></label>
        <CheckList items={planItems} selected={form.plans} onChange={(plans) => set({ plans })} emptyText="No plans yet. Add one in the Plans tab." />
      </div>
      <div className="grid gap-3">
        <label className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer ${form.show_in_list ? 'border-primary bg-primary-50' : 'border-gray-200'}`}>
          <input type="checkbox" className="mt-1 accent-primary" checked={form.show_in_list} onChange={(e) => set({ show_in_list: e.target.checked })} />
          <span className="text-sm"><b>Show in &ldquo;View all coupons&rdquo;</b><span className="block text-[11px] text-gray-500">Off = hidden; it works only when someone types the code.</span></span>
        </label>
      </div>
    </>
  );
}

const FORMS = { plans: PlanForm, features: FeatureForm, pricing: PricingForm, promos: PromoForm, offers: OfferForm };
const NOUN = { plans: 'Plan', features: 'Feature', pricing: 'Price', promos: 'Promo Code', offers: 'Offer Popup' };

// ---------- cards ----------

function PlanCard({ plan, data, lookups, ...actions }) {
  const prices = data.pricing.filter((p) => p.planId === plan.id);
  const features = plan.features.map((id) => lookups.feature.get(id)).filter(Boolean);
  return (
    <div className={`relative bg-white rounded-xl border shadow-sm p-5 flex flex-col gap-3 ${plan.is_popular ? 'border-primary/50 ring-1 ring-primary/20' : 'border-gray-200'} ${plan.is_active ? '' : 'opacity-70'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-bold text-lg text-gray-900">{plan.name}</h4>
            {plan.is_popular && <Badge color="orange">Popular</Badge>}
          </div>
          <code className="text-[11px] text-gray-500 bg-gray-100 rounded px-1.5 py-0.5">{plan.code}</code>
        </div>
        {statusBadge(plan)}
      </div>
      {plan.tagline && <p className="text-xs text-gray-500 -mt-1">{plan.tagline}</p>}

      <div className="bg-gray-50 rounded-lg px-3 py-2">
        {prices.length ? (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {prices.map((p) => (
              <span key={p.id} className={p.is_active ? 'text-gray-800' : 'text-gray-400 line-through'}>
                <b>{rupee(p.price)}</b> / {durationLabel(p)}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-amber-700">No price yet – add one in Pricing, or the plan won&apos;t show on the site.</p>
        )}
      </div>

      <div>
        <div className="text-[11px] uppercase tracking-wide text-gray-400 font-semibold mb-1">Features</div>
        {features.length ? (
          <ul className="space-y-1">
            {features.slice(0, 5).map((f) => <li key={f.id} className="text-sm text-gray-700 flex gap-2"><span className="text-emerald-600">✓</span>{f.title}</li>)}
            {features.length > 5 && <li className="text-xs text-gray-500 pl-5">+{features.length - 5} more</li>}
          </ul>
        ) : <span className="text-xs text-gray-400">No features selected</span>}
      </div>

      <AllIndia />
      <CardActions item={plan} {...actions} />
    </div>
  );
}

function FeatureCard({ feature, usedIn, ...actions }) {
  const points = feature.points || [];
  return (
    <div className={`bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col gap-3 ${feature.is_active ? '' : 'opacity-70'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-8 h-8 shrink-0 rounded-lg bg-primary-50 text-primary flex items-center justify-center font-bold">✓</span>
          <h4 className="font-bold text-gray-900 pt-1">{feature.title}</h4>
        </div>
        {statusBadge(feature)}
      </div>
      {points.length ? (
        <ul className="space-y-1 pl-1">
          {points.map((p, i) => <li key={i} className="text-xs text-gray-600 flex gap-2"><span className="text-gray-300">•</span>{p}</li>)}
        </ul>
      ) : <p className="text-xs text-gray-400">No description points</p>}
      <p className="text-[11px] text-gray-400">Used in {usedIn.length ? usedIn.join(', ') : 'no plan yet'}</p>
      <CardActions item={feature} {...actions} />
    </div>
  );
}

function PricingCard({ price, plan, ...actions }) {
  const off = price.mrp > price.price ? Math.round((1 - price.price / price.mrp) * 100) : 0;
  return (
    <div className={`bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex flex-col gap-3 ${price.is_active && plan?.is_active !== false ? '' : 'opacity-70'}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-primary">{plan ? plan.name : 'Deleted plan'}</div>
          <div className="text-sm font-semibold text-gray-700">{durationLabel(price)}</div>
          {price.duration_unit === 'days' && <div className="mt-1"><Badge color="yellow">In days – hidden on site, edit to set months</Badge></div>}
        </div>
        {statusBadge(price)}
      </div>
      <div className="flex items-baseline gap-2 flex-wrap">
        <span className="text-2xl font-extrabold text-gray-900">{rupee(price.price)}</span>
        {off > 0 && <span className="text-sm text-gray-400 line-through">{rupee(price.mrp)}</span>}
        {off > 0 && <Badge color="green">{off}% off</Badge>}
      </div>
      <div className="flex items-center gap-2 bg-primary-50 rounded-lg px-3 py-2 text-sm">
        <span>📞</span><b>{price.credits}</b> contact credits
      </div>
      <CardActions item={price} {...actions} />
    </div>
  );
}

function PromoCard({ promo, lookups, offerPromoIds, ...actions }) {
  const plans = promo.plans.map((id) => lookups.plan.get(id)?.name).filter(Boolean);
  return (
    <div className={`bg-white rounded-xl border border-gray-200 shadow-sm flex flex-col overflow-hidden ${promo.is_active ? '' : 'opacity-75'}`}>
      <div className={`px-5 py-4 flex items-center justify-between border-b border-dashed ${promo.is_active ? 'bg-gradient-to-r from-primary-50 to-white border-primary/30' : 'bg-gray-50 border-gray-200'}`}>
        <div>
          <code className="text-lg font-extrabold tracking-wider text-gray-900">{promo.code}</code>
          <div className="text-xs text-gray-500">Promo code</div>
        </div>
        <div className="text-right">
          <div className="text-2xl font-extrabold text-primary">{promo.discount_percent}%</div>
          <div className="text-[11px] text-gray-500 -mt-1">OFF</div>
        </div>
      </div>
      <div className="p-5 flex flex-col gap-3 flex-1">
        <div className="flex items-center justify-between">
          <span className="text-xs text-gray-500">Discount</span>
          {promo.is_active ? <Badge color="green">Active</Badge> : <Badge color="red">Inactive</Badge>}
        </div>
        <div>
          <div className="text-[11px] uppercase tracking-wide text-gray-400 font-semibold mb-1">Plans</div>
          <Chips items={plans} empty="All plans" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {promo.show_in_list ? <Badge color="blue">Shown in coupon list</Badge> : <Badge color="gray">Hidden (type to use)</Badge>}
          {offerPromoIds.has(promo.id) && <Badge color="purple">Used in offer popup</Badge>}
        </div>
        <AllIndia />
        <CardActions item={promo} {...actions} />
      </div>
    </div>
  );
}

// ---------- page ----------

export default function SubscriptionClient({ data, initialTab }) {
  const router = useRouter();
  const startTab = initialTab === 'offer' ? 'offers' : initialTab;
  const [tab, setTab] = useState(TABS.some((t) => t.key === startTab) ? startTab : 'plans');
  const [modal, setModal] = useState(null); // { kind, form }
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [planFilter, setPlanFilter] = useState('');

  const lookups = useMemo(() => ({
    plan: new Map(data.plans.map((p) => [p.id, p])),
    feature: new Map(data.features.map((f) => [f.id, f])),
  }), [data]);

  const counts = { plans: data.plans.length, features: data.features.length, pricing: data.pricing.length, promos: data.promos.length, offers: data.offers.length };

  // Coupons used by an active offer popup, and the popup most users see: among active popups with an
  // active coupon, the biggest discount (the site picks per plan, so a plan-limited coupon may differ).
  const promoById = new Map(data.promos.map((p) => [p.id, p]));
  const offerPromoIds = new Set(data.offers.filter((o) => o.is_active).flatMap((o) => (o.type === 'spin' ? o.slots.map((r) => r.promoId) : [o.promoId])));
  const liveSpin = data.offers
    .filter((o) => o.type === 'spin' && o.is_active && o.slots.filter((r) => promoById.get(r.promoId)?.is_active).length >= 2)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  const liveOffer = data.offers
    .filter((o) => o.type !== 'spin' && o.is_active && promoById.get(o.promoId)?.is_active)
    .sort((a, b) => promoById.get(b.promoId).discount_percent - promoById.get(a.promoId).discount_percent)[0];

  function switchTab(key) {
    setTab(key);
    window.history.replaceState(null, '', `?tab=${key}`);
  }

  function openAdd(kind = tab) {
    setError('');
    const form = { ...EMPTY[kind] };
    if (kind === 'pricing' && planFilter) form.planId = planFilter;
    setModal({ kind, form });
  }

  function openEdit(kind, item) {
    setError('');
    const form = { ...EMPTY[kind], ...item };
    if (kind === 'features') form.points = (item.points || []).join('\n');
    if (kind === 'pricing') form.mrp = item.mrp || '';
    if (kind === 'offers') {
      form.type = item.type || 'timer';
      form.points = (item.points || []).join('\n');
      form.show_on = item.show_on?.length ? item.show_on : ['plans_back', 'checkout_back'];
      if (!item.slots?.length) form.slots = EMPTY.offers.slots;
    }
    setModal({ kind, form });
  }

  const closeModal = () => { if (!saving) setModal(null); };
  const setForm = (patch) => setModal((m) => ({ ...m, form: { ...m.form, ...patch } }));

  async function save(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await clientFetchJson(`/admin/subscription/${modal.kind}/save`, { method: 'POST', body: JSON.stringify(modal.form) });
      setModal(null);
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function act(kind, item, action) {
    if (action === 'delete') {
      const name = item.name || item.title || item.code || durationLabel(item);
      const extra = kind === 'plans' ? ' Its prices will be deleted too.' : kind === 'features' ? ' It will be removed from every plan.' : '';
      if (!confirm(`Delete ${NOUN[kind].toLowerCase()} "${name}"?${extra}`)) return;
    }
    setBusyId(item.id);
    try {
      await clientFetchJson(`/admin/subscription/${kind}/${item.id}/${action}`, { method: 'POST' });
      router.refresh();
    } catch (err) {
      alert('Error: ' + err.message);
    } finally {
      setBusyId(null);
    }
  }

  const actionsFor = (kind, item) => ({
    busy: busyId === item.id,
    onEdit: () => openEdit(kind, item),
    onToggle: () => act(kind, item, 'toggle'),
    onDelete: () => act(kind, item, 'delete'),
  });

  const current = TABS.find((t) => t.key === tab);
  // Grouped by plan (in the Plans tab's order), shortest duration first.
  const planOrder = new Map(data.plans.map((p, i) => [p.id, i]));
  const days = (p) => p.duration_value * (p.duration_unit === 'days' ? 1 : 30);
  const pricing = (planFilter ? data.pricing.filter((p) => p.planId === planFilter) : data.pricing)
    .slice()
    .sort((a, b) => (planOrder.get(a.planId) ?? 999) - (planOrder.get(b.planId) ?? 999) || days(a) - days(b));
  const grid = 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4';
  const Form = modal && FORMS[modal.kind];

  return (
    <div>
      {/* Header + section buttons */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 mb-6">
        <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Subscription</h1>
            <p className="text-sm text-gray-500">Manage the plans users can buy on the website. Live page: <a href="/plans/" target="_blank" rel="noreferrer" className="text-primary hover:underline">/plans ↗</a></p>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => switchTab(t.key)}
                className={`text-left rounded-xl border-2 px-4 py-3 transition-all ${active ? 'border-primary bg-primary-50 shadow-sm' : 'border-gray-100 bg-gray-50 hover:border-gray-300'}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{t.icon}</span>
                  {counts[t.key] !== undefined && <span className={`text-xs font-bold rounded-full px-2 py-0.5 ${active ? 'bg-primary text-white' : 'bg-white text-gray-600 border border-gray-200'}`}>{counts[t.key]}</span>}
                </div>
                <div className={`mt-2 font-bold ${active ? 'text-primary' : 'text-gray-900'}`}>{t.label}</div>
                <div className="text-[11px] text-gray-500 leading-tight">{t.hint}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section toolbar */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <h2 className="text-lg font-bold text-gray-900">{current.icon} {current.label}</h2>
        <div className="flex items-center gap-2">
          {tab === 'pricing' && (
            <select className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white" value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
              <option value="">All plans</option>
              {data.plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
          {NOUN[tab] && (
            <button type="button" onClick={() => openAdd()} className="bg-btn hover:bg-btn-hover text-white rounded-lg px-4 py-2 text-sm font-semibold shadow-sm">
              + Add {NOUN[tab]}
            </button>
          )}
        </div>
      </div>

      {tab === 'plans' && (data.plans.length ? (
        <div className={grid}>
          {data.plans.map((p) => <PlanCard key={p.id} plan={p} data={data} lookups={lookups} {...actionsFor('plans', p)} />)}
        </div>
      ) : <EmptyState icon="💎" text="No plans yet. Add features first, then create a plan." onAdd={() => openAdd('plans')} addLabel="Add Plan" />)}

      {tab === 'features' && (data.features.length ? (
        <div className={grid}>
          {data.features.map((f) => (
            <FeatureCard key={f.id} feature={f} usedIn={data.plans.filter((p) => p.features.includes(f.id)).map((p) => p.name)} {...actionsFor('features', f)} />
          ))}
        </div>
      ) : <EmptyState icon="✨" text="No features yet. Add things like Verified Properties, Saved Properties, Contacted Properties." onAdd={() => openAdd('features')} addLabel="Add Feature" />)}

      {tab === 'pricing' && (!data.plans.length ? (
        <EmptyState icon="💰" text="Create a plan first, then add its prices here." onAdd={() => switchTab('plans')} addLabel="Go to Plans" />
      ) : pricing.length ? (
        <div className={grid}>
          {pricing.map((p) => <PricingCard key={p.id} price={p} plan={lookups.plan.get(p.planId)} {...actionsFor('pricing', p)} />)}
        </div>
      ) : <EmptyState icon="💰" text="No prices yet. Add a price, duration and contact credits for a plan." onAdd={() => openAdd('pricing')} addLabel="Add Price" />)}

      {tab === 'promos' && (data.promos.length ? (
        <div className={grid}>
          {data.promos.map((p) => <PromoCard key={p.id} promo={p} lookups={lookups} offerPromoIds={offerPromoIds} {...actionsFor('promos', p)} />)}
        </div>
      ) : <EmptyState icon="🏷️" text="No promo codes yet." onAdd={() => openAdd('promos')} addLabel="Add Promo Code" />)}

      {tab === 'offers' && (data.offers.length ? (
        <>
          <p className="text-xs text-gray-500 -mt-2 mb-4"><b>Timer offers</b> show on the Review &amp; Pay page when a user goes back or closes payment (several active: the biggest discount on the plan wins). <b>Spin &amp; Win</b> shows at the places you tick (plans page back, Review &amp; Pay back, payment closed); on Review &amp; Pay it replaces the timer offer at those moments. Several active: the newest is used.</p>
          <div className={grid}>
            {data.offers.map((o) => (
              <OfferPopupCard key={o.id} offer={o} data={data} isLive={liveOffer?.id === o.id || liveSpin?.id === o.id} actions={<CardActions item={o} {...actionsFor('offers', o)} />} />
            ))}
          </div>
        </>
      ) : <EmptyState icon="🎁" text={data.promos.length ? 'No offer popups yet. Create one to win back users who leave checkout.' : 'Create a promo code first, then make an offer popup with it.'} onAdd={() => (data.promos.length ? openAdd('offers') : switchTab('promos'))} addLabel={data.promos.length ? 'Add Offer Popup' : 'Go to Promo Codes'} />)}


      {modal && (
        <Modal title={`${modal.form.id ? 'Edit' : 'Add'} ${NOUN[modal.kind]}`} onClose={closeModal} wide={modal.kind === 'offers'}>
          <form onSubmit={save}>
            <div className="px-5 py-4 space-y-4">
              {error && <div className="bg-red-100 text-red-800 px-3 py-2 rounded-lg text-sm">{error}</div>}
              <Form form={modal.form} set={setForm} data={data} />
            </div>
            <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100 bg-gray-50 rounded-b-xl">
              <button type="button" onClick={closeModal} className="px-4 py-2 text-sm font-semibold rounded-lg border border-gray-200 bg-white hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={saving} className="bg-btn hover:bg-btn-hover text-white rounded-lg px-5 py-2 text-sm font-semibold disabled:opacity-60">
                {saving ? 'Saving…' : modal.form.id ? 'Update' : `Add ${NOUN[modal.kind]}`}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
