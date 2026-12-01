'use client';

import { useMemo } from 'react';
import OfferCard, { OFFER_THEMES } from '@/components/OfferCard';
import SpinCard from '@/components/SpinCard';
import Badge from '@/components/admin/Badge';

// Admin > Subscription > Offer Popups: the add/edit form (inside the tab's popup) and the card.
// Two types:
//  - Timer offer ("Just for you") on /plans/checkout, when the user goes back or closes payment;
//    "Claim & Pay" applies its coupon and opens Razorpay. Several active: biggest discount wins.
//  - Spin & Win on /plans, when the user presses back; the server picks one option by its chance and
//    the won coupon is applied at checkout. Several active: the newest is used.

export const OFFER_EMPTY = {
  id: '',
  type: 'timer',
  name: '',
  slots: [{ promoId: '', weight: 60 }, { promoId: '', weight: 30 }, { promoId: '', weight: 10 }],
  points: 'Unlock savings\nContact owners directly',
  repeat_days: 7,
  show_on: ['plans_back', 'checkout_back'],
  promoId: '',
  on_back: true,
  on_payment_close: true,
  timer_seconds: 60,
  heading: 'A special price for you',
  badge: 'Extra',
  subheading: 'Unlock an extra discount before the timer runs out',
  claim_text: 'Unlock & Pay',
  decline_text: 'Maybe later',
  theme: 'berry',
  is_active: true,
};

const TIMERS = [30, 60, 120, 180, 300];
const input = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary';
const label = 'block text-xs font-semibold text-gray-700 mb-1';
const discounted = (price, percent) => Math.max(0, Math.round(price * (100 - percent) / 100));
const timerLabel = (s) => (s < 60 ? `${s} sec` : `${s / 60} min`);

function samplePriceOf(data) {
  const pr = data.pricing.find((p) => p.is_active && p.duration_unit !== 'days') || data.pricing[0];
  return pr ? pr.price : 4000;
}

function Section({ n, title, children }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <span className="w-5 h-5 rounded-full bg-primary text-white text-[11px] font-bold flex items-center justify-center">{n}</span>
        <span className="text-sm font-bold text-gray-900">{title}</span>
      </div>
      {children}
    </div>
  );
}

// The form shown in the Add / Edit popup: settings on the left, live preview on the right.
const TIMER_TEXT = { heading: 'A special price for you', subheading: 'Unlock an extra discount before the timer runs out', claim_text: 'Unlock & Pay' };
const SPIN_TEXT = { heading: 'Spin & Win', subheading: 'Win an instant discount on AllFlats plans', claim_text: 'Spin now' };
const REPEATS = [0, 1, 3, 7, 30]; // 0 = every visit
const repeatLabel = (d) => (Number(d) === 0 ? 'Every visit' : `Once every ${d} day${Number(d) === 1 ? '' : 's'}`);
const SPIN_PLACES = [
  ['plans_back', 'Back on the plans page', 'User presses back on /plans'],
  ['checkout_back', 'Back on Review & Pay', 'User presses back on the checkout page'],
  ['payment_close', 'Payment window closed', 'User closes Razorpay without paying'],
];
const placeLabel = { plans_back: 'Plans page back', checkout_back: 'Review & Pay back', payment_close: 'Payment closed' };

function TypeSwitch({ form, set }) {
  // Switching type swaps the default texts, but keeps anything the admin already typed.
  const switchTo = (type) => {
    if (type === form.type) return;
    const from = type === 'spin' ? TIMER_TEXT : SPIN_TEXT;
    const to = type === 'spin' ? SPIN_TEXT : TIMER_TEXT;
    const patch = { type };
    Object.keys(to).forEach((k) => { if (!form[k] || form[k] === from[k]) patch[k] = to[k]; });
    set(patch);
  };
  return (
    <div className="grid sm:grid-cols-2 gap-2">
      {[
        ['timer', '⏱ Timer offer', 'On the Review & Pay page when a user goes back or closes payment'],
        ['spin', '🎰 Spin & Win', 'A prize wheel when a user goes back (plans page, Review & Pay or closing payment)'],
      ].map(([key, title, hint]) => (
        <button key={key} type="button" onClick={() => switchTo(key)} className={`text-left rounded-xl border-2 p-3 ${form.type === key ? 'border-primary bg-primary-50' : 'border-gray-200 hover:border-gray-300'}`}>
          <div className="font-bold text-gray-900">{title}</div>
          <div className="text-[11px] text-gray-500 mt-0.5">{hint}</div>
        </button>
      ))}
    </div>
  );
}

function SpinFields({ form, set, data }) {
  const slots = form.slots || [];
  const total = slots.reduce((n, r) => n + (Number(r.weight) || 0), 0);
  const setSlot = (i, patch) => set({ slots: slots.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  return (
    <>
      <Section n={1} title="Spin options (coupons it can land on)">
        <div className="space-y-2">
          {slots.map((r, i) => {
            const promo = data.promos.find((p) => p.id === r.promoId);
            const chance = total ? Math.round(((Number(r.weight) || 0) / total) * 100) : 0;
            return (
              <div key={i}>
              <div className="flex items-center gap-2">
                <select className={`${input} flex-1`} value={r.promoId} onChange={(e) => setSlot(i, { promoId: e.target.value })}>
                  <option value="">Select a promo code…</option>
                  {data.promos.map((p) => <option key={p.id} value={p.id}>{p.code} – {p.discount_percent}% off{p.is_active ? '' : ' (inactive)'}</option>)}
                </select>
                <div className="relative w-28 shrink-0">
                  <input type="number" min={0} max={1000} className={`${input} pr-14`} value={r.weight} onChange={(e) => setSlot(i, { weight: e.target.value })} aria-label="Chance" />
                  <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-gray-400">{chance}%</span>
                </div>
                <button type="button" disabled={slots.length <= 2} onClick={() => set({ slots: slots.filter((_, j) => j !== i) })} className="w-9 h-9 shrink-0 rounded-lg text-red-500 hover:bg-red-50 disabled:opacity-30" aria-label="Remove option">✕</button>
              </div>
              {promo && !promo.is_active && <p className="text-[11px] text-amber-700 mt-0.5">This coupon is inactive, so this option is skipped.</p>}
              {promo && promo.plans?.length > 0 && <p className="text-[11px] text-amber-700 mt-0.5">Works on some plans only: a winner who picks another plan can&apos;t use it.</p>}
              </div>
            );
          })}
        </div>
        <div className="flex items-center justify-between mt-2">
          <button type="button" disabled={slots.length >= 6} onClick={() => set({ slots: [...slots, { promoId: '', weight: 10 }] })} className="text-sm font-semibold text-primary hover:underline disabled:opacity-40">+ Add option</button>
          <span className="text-[11px] text-gray-400">The number is the chance: bigger = lands more often. Coupons for all plans work best.</span>
        </div>
        {!data.promos.length && <p className="text-xs text-amber-700 mt-1.5">Create promo codes first (they can stay hidden from the coupon list).</p>}
      </Section>

      <Section n={2} title="Where should it show?">
        <div className="grid sm:grid-cols-3 gap-2">
          {SPIN_PLACES.map(([key, title, hint]) => {
            const on = (form.show_on || []).includes(key);
            return (
              <label key={key} className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer ${on ? 'border-primary bg-primary-50' : 'border-gray-200'}`}>
                <input
                  type="checkbox"
                  className="mt-1 accent-primary"
                  checked={on}
                  onChange={(e) => set({ show_on: e.target.checked ? [...(form.show_on || []), key] : (form.show_on || []).filter((v) => v !== key) })}
                />
                <span className="text-sm"><b>{title}</b><span className="block text-[11px] text-gray-500">{hint}</span></span>
              </label>
            );
          })}
        </div>
        <p className="text-[11px] text-gray-400 mt-1.5">On Review &amp; Pay the wheel shows <b>every time</b> a user tries to leave (once per visit) and replaces the timer offer at the moments you tick.</p>
      </Section>

      <Section n={3} title="How often can a visitor spin?">
        <div className="flex flex-wrap gap-2">
          {REPEATS.map((d) => (
            <button key={d} type="button" onClick={() => set({ repeat_days: d })} className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${Number(form.repeat_days) === d ? 'bg-primary text-white border-primary' : 'border-gray-200 text-gray-700 hover:border-primary'}`}>
              {repeatLabel(d)}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-gray-500 mt-1.5">
          This limits the <b>plans page</b> only: after the wheel has shown there, the same browser won&apos;t see it
          on the plans page again until this time passes. On Review &amp; Pay it shows on every visit. It also doesn&apos;t show while the visitor has an unused win
          (until they buy, press Remove, or 2 days pass). For testing, pick <b>Every visit</b>.
        </p>
      </Section>

      <Section n={4} title="Texts">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className={label}>Heading</label>
            <input className={input} maxLength={40} value={form.heading} onChange={(e) => set({ heading: e.target.value })} />
          </div>
          <div>
            <label className={label}>Button</label>
            <input className={input} maxLength={30} value={form.claim_text} onChange={(e) => set({ claim_text: e.target.value })} />
          </div>
        </div>
        <div className="mt-3">
          <label className={label}>Line under the heading</label>
          <input className={input} maxLength={80} value={form.subheading} onChange={(e) => set({ subheading: e.target.value })} />
        </div>
        <div className="mt-3">
          <label className={label}>Benefit points <span className="font-normal text-gray-400">(one per line, up to 4)</span></label>
          <textarea className={input} rows={2} value={form.points} onChange={(e) => set({ points: e.target.value })} />
        </div>
      </Section>
    </>
  );
}

function ThemeAndActive({ form, set, n }) {
  return (
    <>
      <Section n={n} title="Colour">
        <div className="grid grid-cols-4 gap-2">
          {Object.entries(OFFER_THEMES).map(([key, t]) => (
            <button key={key} type="button" onClick={() => set({ theme: key })} className={`rounded-lg border-2 p-1.5 text-left ${form.theme === key ? 'border-primary' : 'border-gray-200 hover:border-gray-300'}`}>
              <span className={`block h-8 rounded-md ${t.swatch}`} />
              <span className="block text-xs font-semibold text-gray-800 mt-1">{t.label}</span>
            </button>
          ))}
        </div>
      </Section>
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input type="checkbox" className="accent-primary" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} />
        Active (show on the website)
      </label>
    </>
  );
}

const pointsList = (v) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((p) => p.trim()).filter(Boolean).slice(0, 4);

export function OfferForm({ form, set, data }) {
  if (form.type === 'spin') {
    const options = (form.slots || []).map((r) => data.promos.find((p) => p.id === r.promoId)?.discount_percent).filter(Boolean);
    return (
      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
        <div className="space-y-5">
          <TypeSwitch form={form} set={set} />
          <div>
            <label className={label}>Popup name <span className="font-normal text-gray-400">(only you see this)</span></label>
            <input className={input} maxLength={60} placeholder="Weekend spin" value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <SpinFields form={form} set={set} data={data} />
          <ThemeAndActive form={form} set={set} n={5} />
        </div>
        <div className="lg:sticky lg:top-0 self-start">
          <div className="text-xs font-semibold text-gray-500 mb-2">Live preview {options.length ? '' : '(sample options)'}</div>
          <div className="rounded-2xl bg-gray-900 p-3 flex justify-center pointer-events-none select-none">
            <div className="origin-top scale-[0.75] -mb-32">
              <SpinCard offer={{ ...form, points: pointsList(form.points), options: options.length >= 2 ? options : [10, 20, 30] }} />
            </div>
          </div>
        </div>
      </div>
    );
  }
  return <TimerForm form={form} set={set} data={data} />;
}

function TimerForm({ form, set, data }) {
  const promo = data.promos.find((p) => p.id === form.promoId);
  const planNames = (promo?.plans || []).map((id) => data.plans.find((p) => p.id === id)?.name).filter(Boolean);
  const samplePrice = useMemo(() => samplePriceOf(data), [data]);
  const percent = promo ? promo.discount_percent : 30;

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
      <div className="space-y-5">
        <TypeSwitch form={form} set={set} />
        <div>
          <label className={label}>Popup name <span className="font-normal text-gray-400">(only you see this, e.g. &ldquo;Diwali offer&rdquo;)</span></label>
          <input className={input} maxLength={60} placeholder="Diwali offer" value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </div>

        <Section n={1} title="Which coupon does it give?">
          <select className={input} value={form.promoId} onChange={(e) => set({ promoId: e.target.value })}>
            <option value="">Select a promo code…</option>
            {data.promos.map((p) => (
              <option key={p.id} value={p.id}>{p.code} – {p.discount_percent}% off{p.is_active ? '' : ' (inactive)'}</option>
            ))}
          </select>
          {!data.promos.length && <p className="text-xs text-amber-700 mt-1.5">No promo codes yet. Create one in the Promo Codes tab first (it can stay hidden from the coupon list).</p>}
          {promo && !promo.is_active && <p className="text-xs text-amber-700 mt-1.5">This coupon is inactive, so the popup won&apos;t show until you activate it.</p>}
          {promo && <p className="text-xs text-gray-500 mt-1.5">Works on: {planNames.length ? planNames.join(', ') : 'all plans'}.</p>}
        </Section>

        <Section n={2} title="When should it show?">
          <div className="grid sm:grid-cols-2 gap-2">
            {[
              ['on_back', 'User presses Back', 'On the Review & Pay page'],
              ['on_payment_close', 'User closes payment', 'Closes Razorpay without paying'],
            ].map(([key, title, hint]) => (
              <label key={key} className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer ${form[key] ? 'border-primary bg-primary-50' : 'border-gray-200'}`}>
                <input type="checkbox" className="mt-1 accent-primary" checked={form[key]} onChange={(e) => set({ [key]: e.target.checked })} />
                <span className="text-sm"><b>{title}</b><span className="block text-[11px] text-gray-500">{hint}</span></span>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-xs font-semibold text-gray-700 mr-1">Timer</span>
            {TIMERS.map((s) => (
              <button key={s} type="button" onClick={() => set({ timer_seconds: s })} className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${Number(form.timer_seconds) === s ? 'bg-primary text-white border-primary' : 'border-gray-200 text-gray-700 hover:border-primary'}`}>
                {timerLabel(s)}
              </button>
            ))}
          </div>
        </Section>

        <Section n={3} title="Texts">
          <div className="grid sm:grid-cols-[1fr_110px] gap-3">
            <div>
              <label className={label}>Heading</label>
              <input className={input} maxLength={40} value={form.heading} onChange={(e) => set({ heading: e.target.value })} />
            </div>
            <div>
              <label className={label}>Small tag</label>
              <input className={input} maxLength={12} placeholder="(none)" value={form.badge} onChange={(e) => set({ badge: e.target.value })} />
            </div>
          </div>
          <div className="mt-3">
            <label className={label}>Line under the discount</label>
            <input className={input} maxLength={80} value={form.subheading} onChange={(e) => set({ subheading: e.target.value })} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <div>
              <label className={label}>Main button <span className="font-normal text-gray-400">(+ price)</span></label>
              <input className={input} maxLength={30} value={form.claim_text} onChange={(e) => set({ claim_text: e.target.value })} />
            </div>
            <div>
              <label className={label}>&ldquo;No thanks&rdquo; link</label>
              <input className={input} maxLength={50} value={form.decline_text} onChange={(e) => set({ decline_text: e.target.value })} />
            </div>
          </div>
        </Section>

        <ThemeAndActive form={form} set={set} n={4} />
      </div>

      <div className="lg:sticky lg:top-0 self-start">
        <div className="text-xs font-semibold text-gray-500 mb-2">Live preview {promo ? '' : '(sample 30%)'}</div>
        <div className="rounded-2xl bg-gray-900 p-3 flex justify-center pointer-events-none select-none">
          <div className="origin-top scale-[0.8] -mb-28">
            <OfferCard
              offer={{ ...form, discount_percent: percent }}
              left={Number(form.timer_seconds) || 60}
              newTotal={discounted(samplePrice, percent)}
              oldTotal={samplePrice}
            />
          </div>
        </div>
        <p className="text-[11px] text-gray-400 mt-2">Sample price ₹{samplePrice.toLocaleString('en-IN')}. Each user sees their own plan&apos;s price.</p>
      </div>
    </div>
  );
}

// Card in the Offer Popups grid.
export function OfferPopupCard({ offer, data, isLive, actions }) {
  if (offer.type === 'spin') return <SpinPopupCard offer={offer} data={data} isLive={isLive} actions={actions} />;
  const t = OFFER_THEMES[offer.theme] || OFFER_THEMES.berry;
  const promo = data.promos.find((p) => p.id === offer.promoId);
  const moments = [offer.on_back && 'Back', offer.on_payment_close && 'Payment closed'].filter(Boolean);

  return (
    <div className={`bg-white rounded-xl border shadow-sm flex flex-col overflow-hidden ${isLive ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-gray-200'} ${offer.is_active ? '' : 'opacity-75'}`}>
      <div className={`relative px-5 py-5 text-white text-center ${t.bg}`}>
        <div className="text-xs font-semibold text-white/80">{offer.heading}</div>
        <div className="text-3xl font-black tracking-tight mt-1">{promo ? `${promo.discount_percent}%` : '–'} OFF</div>
        <div className="text-[11px] text-white/70 mt-1">{offer.subheading}</div>
        {isLive && <span className="absolute top-2 right-2 text-[10px] font-bold bg-emerald-400 text-emerald-950 rounded-full px-2 py-0.5">LIVE</span>}
      </div>
      <div className="p-5 flex flex-col gap-3 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h4 className="font-bold text-gray-900">{offer.name}</h4>
          {offer.is_active ? <Badge color="green">Active</Badge> : <Badge color="gray">Inactive</Badge>}
        </div>
        <div className="text-sm text-gray-700">
          Coupon:{' '}
          {promo ? <code className="font-bold">{promo.code}</code> : <span className="text-red-600 font-semibold">deleted – pick another</span>}
          {promo && !promo.is_active && <span className="text-xs text-amber-700"> (coupon inactive)</span>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {moments.map((m) => <span key={m} className="text-[11px] bg-gray-100 text-gray-700 rounded-full px-2 py-0.5">On {m}</span>)}
          <span className="text-[11px] bg-gray-100 text-gray-700 rounded-full px-2 py-0.5">⏱ {timerLabel(offer.timer_seconds)}</span>
          <span className="text-[11px] bg-gray-100 text-gray-700 rounded-full px-2 py-0.5">{t.label}</span>
        </div>
        {actions}
      </div>
    </div>
  );
}

function SpinPopupCard({ offer, data, isLive, actions }) {
  const t = OFFER_THEMES[offer.theme] || OFFER_THEMES.berry;
  const total = offer.slots.reduce((n, r) => n + (r.weight || 0), 0);
  const rows = offer.slots.map((r) => ({ ...r, promo: data.promos.find((p) => p.id === r.promoId) }));
  const usable = rows.filter((r) => r.promo?.is_active).length;
  return (
    <div className={`bg-white rounded-xl border shadow-sm flex flex-col overflow-hidden ${isLive ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-gray-200'} ${offer.is_active ? '' : 'opacity-75'}`}>
      <div className={`relative px-5 py-5 text-white text-center ${t.bg}`}>
        <div className="text-xs font-semibold text-white/80">🎰 {offer.heading}</div>
        <div className="flex justify-center gap-1.5 mt-2">
          {rows.map((r, i) => (
            <span key={i} className="min-w-[52px] rounded-lg bg-white/15 px-2 py-1.5 text-lg font-black">{r.promo ? `${r.promo.discount_percent}%` : '–'}</span>
          ))}
        </div>
        {isLive && <span className="absolute top-2 right-2 text-[10px] font-bold bg-emerald-400 text-emerald-950 rounded-full px-2 py-0.5">LIVE</span>}
      </div>
      <div className="p-5 flex flex-col gap-3 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h4 className="font-bold text-gray-900">{offer.name}</h4>
          {offer.is_active ? <Badge color="green">Active</Badge> : <Badge color="gray">Inactive</Badge>}
        </div>
        <ul className="text-xs text-gray-600 space-y-0.5">
          {rows.map((r, i) => (
            <li key={i} className="flex justify-between">
              <span>{r.promo ? <code className="font-bold">{r.promo.code}</code> : <span className="text-red-600">coupon deleted</span>}{r.promo && !r.promo.is_active ? ' (inactive)' : ''}</span>
              <span>{total ? Math.round(((r.weight || 0) / total) * 100) : 0}% chance</span>
            </li>
          ))}
        </ul>
        {usable < 2 && <p className="text-[11px] text-amber-700">Needs at least 2 active coupons to show.</p>}
        <div className="flex flex-wrap gap-1.5">
          {(offer.show_on?.length ? offer.show_on : ['plans_back', 'checkout_back']).map((k) => (
            <span key={k} className="text-[11px] bg-gray-100 text-gray-700 rounded-full px-2 py-0.5">On {placeLabel[k] || k}</span>
          ))}
          <span className="text-[11px] bg-gray-100 text-gray-700 rounded-full px-2 py-0.5">{repeatLabel(offer.repeat_days)}</span>
          <span className="text-[11px] bg-gray-100 text-gray-700 rounded-full px-2 py-0.5">{t.label}</span>
        </div>
        {actions}
      </div>
    </div>
  );
}
