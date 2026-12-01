'use client';

// The "Just for you" offer card: a coupon ticket on a white card. Used by the real popup on
// /plans/checkout (CheckoutClient) and by the live preview in Admin > Subscription > Offer Popups,
// so both always look the same. Texts, timer and colour come from the admin's popup settings.

const rupee = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

// Full class strings (not built from pieces) so Tailwind keeps them in the CSS.
// bg / glow / ring / button / swatch are also used by the Spin & Win wheel and the admin cards.
export const OFFER_THEMES = {
  berry: {
    label: 'Berry',
    bg: 'bg-gradient-to-b from-[#7a1f4a] via-[#4a1450] to-[#22113f]',
    band: 'bg-gradient-to-r from-[#9d174d] to-[#6b21a8]',
    glow: 'bg-pink-500/30',
    ring: '#f472b6',
    accent: 'text-[#9d174d]',
    ticket: 'bg-pink-50 border-pink-300',
    bar: 'bg-gradient-to-r from-pink-500 to-fuchsia-600',
    button: 'from-pink-600 to-fuchsia-700',
    swatch: 'bg-gradient-to-br from-[#7a1f4a] to-[#22113f]',
  },
  sunset: {
    label: 'Sunset',
    bg: 'bg-gradient-to-b from-[#c2410c] via-[#9a3412] to-[#431407]',
    band: 'bg-gradient-to-r from-[#ea580c] to-[#c2410c]',
    glow: 'bg-amber-400/30',
    ring: '#fdba74',
    accent: 'text-[#c2410c]',
    ticket: 'bg-orange-50 border-orange-300',
    bar: 'bg-gradient-to-r from-amber-400 to-orange-600',
    button: 'from-orange-500 to-orange-700',
    swatch: 'bg-gradient-to-br from-[#c2410c] to-[#431407]',
  },
  ocean: {
    label: 'Ocean',
    bg: 'bg-gradient-to-b from-[#1e3a8a] via-[#1e1b4b] to-[#0f172a]',
    band: 'bg-gradient-to-r from-[#2563eb] to-[#1e3a8a]',
    glow: 'bg-sky-400/25',
    ring: '#60a5fa',
    accent: 'text-[#1d4ed8]',
    ticket: 'bg-blue-50 border-blue-300',
    bar: 'bg-gradient-to-r from-sky-400 to-blue-600',
    button: 'from-blue-600 to-indigo-700',
    swatch: 'bg-gradient-to-br from-[#1e3a8a] to-[#0f172a]',
  },
  emerald: {
    label: 'Emerald',
    bg: 'bg-gradient-to-b from-[#047857] via-[#064e3b] to-[#022c22]',
    band: 'bg-gradient-to-r from-[#059669] to-[#065f46]',
    glow: 'bg-emerald-400/25',
    ring: '#6ee7b7',
    accent: 'text-[#047857]',
    ticket: 'bg-emerald-50 border-emerald-300',
    bar: 'bg-gradient-to-r from-lime-400 to-emerald-600',
    button: 'from-emerald-600 to-emerald-800',
    swatch: 'bg-gradient-to-br from-[#047857] to-[#022c22]',
  },
};

const clock = (s) => {
  const v = Math.max(s, 0);
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};

function GiftIcon() {
  return (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 110-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 100-5C13 2 12 7 12 7z" />
    </svg>
  );
}

// offer: { discount_percent, heading, badge, subheading, claim_text, decline_text, theme, timer_seconds }
// left: seconds left on the timer. newTotal / oldTotal: price after claiming / price now.
export default function OfferCard({ offer, left, newTotal, oldTotal, busy = false, onClaim, onDecline, titleId }) {
  const t = OFFER_THEMES[offer.theme] || OFFER_THEMES.berry;
  const total = offer.timer_seconds || 60;
  const pct = Math.max(0, Math.min(100, (Math.max(left, 0) / total) * 100));
  const save = Math.max(0, oldTotal - newTotal);

  return (
    <div className="relative w-full sm:w-[400px] overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white text-gray-900 shadow-2xl">
      {/* Coloured top band */}
      <div className={`relative px-6 pt-5 pb-10 text-white ${t.band}`}>
        <div aria-hidden="true" className="absolute -right-6 -top-8 w-28 h-28 rounded-full bg-white/10" />
        <div aria-hidden="true" className="absolute right-12 -bottom-10 w-20 h-20 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          <span className="w-11 h-11 shrink-0 rounded-xl bg-white/20 flex items-center justify-center"><GiftIcon /></span>
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-extrabold text-white leading-tight">{offer.heading}</h2>
            <p className="text-xs text-white/85">{offer.subheading}</p>
          </div>
        </div>
      </div>

      <div className="relative px-5 pb-5">
        {/* Coupon ticket, overlapping the band */}
        <div className={`relative -mt-7 rounded-xl border-2 border-dashed ${t.ticket} flex items-stretch`}>
          <span aria-hidden="true" className="absolute -left-[9px] top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-r-2 border-dashed border-inherit" />
          <span aria-hidden="true" className="absolute -right-[9px] top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-l-2 border-dashed border-inherit" />
          <div className="px-5 py-3 text-center border-r-2 border-dashed border-inherit">
            {offer.badge && <div className={`text-[10px] font-bold uppercase tracking-widest ${t.accent}`}>{offer.badge}</div>}
            <div className={`text-4xl font-black leading-none ${t.accent}`}>{offer.discount_percent}%</div>
            <div className={`text-xs font-extrabold tracking-[0.25em] ${t.accent}`}>OFF</div>
          </div>
          <div className="flex-1 px-4 py-3 flex flex-col justify-center">
            <div className="text-xs text-gray-500">Your price now</div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-gray-900">{rupee(newTotal)}</span>
              <span className="text-sm text-gray-400 line-through">{rupee(oldTotal)}</span>
            </div>
            {save > 0 && <span className="self-start mt-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 rounded-full px-2 py-0.5">You save {rupee(save)}</span>}
          </div>
        </div>

        {/* Countdown bar */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-600">Offer ends in</span>
            <span className={`font-mono font-bold text-sm ${left <= 10 ? 'text-red-600' : 'text-gray-900'}`}>{clock(left)}</span>
          </div>
          <div className="mt-1.5 h-2 rounded-full bg-gray-100 overflow-hidden">
            <div className={`h-full rounded-full ${t.bar}`} style={{ width: `${pct}%`, transition: 'width 1s linear' }} />
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onClaim}
          className={`mt-5 w-full h-12 rounded-xl font-bold text-white bg-gradient-to-r hover:brightness-110 disabled:opacity-60 shadow-md ${t.button}`}
        >
          {busy ? 'Opening payment…' : `${offer.claim_text} ${rupee(newTotal)}`}
        </button>
        <button type="button" onClick={onDecline} className="mt-3 w-full text-sm font-medium text-gray-500 hover:text-gray-800">
          {offer.decline_text}
        </button>
      </div>
    </div>
  );
}
