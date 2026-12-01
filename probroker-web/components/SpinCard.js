'use client';

import { OFFER_THEMES } from './OfferCard';

// The "Spin & Win" card with a prize wheel. Used by the real popup on /plans (SpinOffer) and the
// admin preview (Admin > Subscription > Offer Popups), so both look the same.
//
// offer:    { heading, subheading, points, claim_text, theme, options: [percent, ...] }
// rotation: wheel angle in degrees (SpinOffer animates it to land on the prize)
// duration: seconds the turn takes (0 = no animation)
// state:    'idle' | 'spinning' | 'won';  wonPercent: the prize, shown when state is 'won'
// winSlice: the slice it stopped on; the others fade out so the prize is easy to see

// Up to 6 options, so every slice gets its own colour.
const COLORS = ['#e11d48', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];
const C = 100; // wheel centre in the 200x200 SVG
const R = 86; // segment radius

// One slice per option: 3 discounts -> 3 slices. Slice k shows option k.
export function wheelSlices(n) {
  return n || 0;
}

// Bigger text when there are fewer, wider slices.
// `at` keeps the number in the outer part of the slice and "OFF" clear of the SPIN hub.
function labelSize(n) {
  if (n <= 3) return { big: 30, small: 11, at: 0.7 };
  if (n === 4) return { big: 25, small: 10, at: 0.72 };
  return { big: 19, small: 8, at: 0.74 };
}

const polar = (r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
};

function slicePath(k, total) {
  const step = 360 / total;
  const [x1, y1] = polar(R, k * step - step / 2);
  const [x2, y2] = polar(R, k * step + step / 2);
  return `M${C},${C} L${x1},${y1} A${R},${R} 0 ${step > 180 ? 1 : 0} 1 ${x2},${y2} Z`;
}

export default function SpinCard({ offer, rotation = 0, duration = 0, state = 'idle', wonPercent, winSlice = -1, useText = 'Choose a plan', wonNote = 'It will be applied automatically when you check out.', onSpin, onUse, onClose, titleId }) {
  const t = OFFER_THEMES[offer.theme] || OFFER_THEMES.berry;
  const opts = offer.options?.length >= 2 ? offer.options : [10, 20, 30];
  const total = wheelSlices(opts.length);
  const step = 360 / total;
  const colorOf = (k) => COLORS[k % COLORS.length];
  const size = labelSize(total);
  const idle = state === 'idle';
  const won = state === 'won';

  return (
    <div className={`relative w-full sm:w-[420px] overflow-hidden rounded-t-2xl sm:rounded-2xl text-white shadow-2xl ${t.bg}`}>
      <div aria-hidden="true" className={`absolute -top-20 -right-16 w-56 h-56 rounded-full blur-3xl ${t.glow}`} />
      <div aria-hidden="true" className="absolute -bottom-24 -left-16 w-56 h-56 rounded-full bg-white/10 blur-3xl" />
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      )}

      <div className="relative px-6 pt-6 pb-6 text-center">
        <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/60">AllFlats</div>
        <h2 id={titleId} className="mt-1 text-3xl font-black tracking-tight text-white">{offer.heading}</h2>
        <p className="mt-1 text-sm text-white/80">{offer.subheading}</p>
        {offer.points?.length > 0 && (
          <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
            {offer.points.map((p, i) => (
              <li key={i} className="flex items-center gap-1.5 text-xs text-white/80">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                {p}
              </li>
            ))}
          </ul>
        )}

        {/* Wheel */}
        <div className="relative mx-auto mt-5 w-[270px] h-[270px] max-w-full">
          {/* Pointer (does not turn) */}
          <svg viewBox="0 0 40 48" className="absolute left-1/2 -top-3 -translate-x-1/2 w-9 h-11 z-20 drop-shadow-[0_3px_3px_rgba(0,0,0,0.45)]" aria-hidden="true">
            <path d="M20 46 L5 18 A16 16 0 1 1 35 18 Z" fill="#f97316" stroke="#fff" strokeWidth="3" />
            <circle cx="20" cy="17" r="6" fill="#fff" />
          </svg>

          <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-[0_10px_25px_rgba(0,0,0,0.45)]" aria-hidden="true">
            {/* Rim */}
            <circle cx={C} cy={C} r="98" fill="#f59e0b" />
            <circle cx={C} cy={C} r="94" fill="#b45309" />
            <circle cx={C} cy={C} r="90" fill="#fbbf24" />
            {/* Turning part */}
            <g style={{ transform: `rotate(${rotation}deg)`, transformOrigin: '100px 100px', transition: duration ? `transform ${duration}s cubic-bezier(0.12, 0.8, 0.15, 1)` : 'none' }}>
              {Array.from({ length: total }, (_, k) => {
                const faded = won && winSlice >= 0 && k !== winSlice;
                return (
                  <g key={k}>
                    <path d={slicePath(k, total)} fill={colorOf(k)} />
                    {/* Label: drawn at the top, then turned to the slice's middle, so it reads outward */}
                    <g transform={`rotate(${k * step} ${C} ${C})`} fill="#fff" fontWeight="900" textAnchor="middle" style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,0.28)', strokeWidth: 2.5 }}>
                      <text x={C} y={C - R * size.at} fontSize={size.big} dominantBaseline="middle">{opts[k % opts.length]}%</text>
                      <text x={C} y={C - R * size.at + size.big * 0.72} fontSize={size.small} letterSpacing="2" dominantBaseline="middle">OFF</text>
                    </g>
                    {/* After a win the other slices get a dark veil, so the prize stands out */}
                    <path d={slicePath(k, total)} fill="#000" style={{ opacity: faded ? 0.5 : 0, transition: 'opacity 0.4s' }} />
                  </g>
                );
              })}
              {/* White dividers between slices */}
              {Array.from({ length: total }, (_, k) => {
                const [x, y] = polar(R, k * step - step / 2);
                return <line key={`d${k}`} x1={C} y1={C} x2={x} y2={y} stroke="#fff" strokeWidth="2.5" />;
              })}
              {won && winSlice >= 0 && <path d={slicePath(winSlice, total)} fill="none" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />}
            </g>
            {/* Ring around the hub */}
            <circle cx={C} cy={C} r="30" fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth="3" />
            {/* Lights on the rim (do not turn) */}
            {Array.from({ length: 16 }, (_, i) => {
              const [x, y] = polar(94, i * 22.5);
              return <circle key={i} cx={x} cy={y} r="2.6" fill={i % 2 ? '#fff' : '#fde68a'} className={state === 'spinning' ? 'animate-pulse' : ''} />;
            })}
          </svg>

          {/* Hub: the SPIN button */}
          <button
            type="button"
            onClick={idle ? onSpin : undefined}
            disabled={!idle}
            aria-label={offer.claim_text}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-[74px] h-[74px] rounded-full border-4 border-white bg-gradient-to-b from-orange-400 to-orange-600 shadow-[0_4px_14px_rgba(0,0,0,0.45)] text-white text-base font-black tracking-wide hover:brightness-110 disabled:cursor-default"
          >
            {state === 'spinning' ? '…' : won ? `${wonPercent}%` : 'SPIN'}
          </button>
        </div>

        <div aria-live="polite">
          {won ? (
            <div className="mt-5">
              <p className="text-lg font-bold">🎉 You won {wonPercent}% OFF!</p>
              <p className="text-xs text-white/70 mt-0.5">{wonNote}</p>
              <button type="button" onClick={onUse} className={`mt-4 w-full h-12 rounded-xl font-bold text-white bg-gradient-to-r hover:brightness-110 shadow-lg ${t.button}`}>
                {useText}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSpin}
              disabled={!idle}
              className={`mt-5 w-full h-12 rounded-xl font-bold text-white bg-gradient-to-r hover:brightness-110 disabled:opacity-70 shadow-lg ${t.button}`}
            >
              {state === 'spinning' ? 'Spinning…' : offer.claim_text}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
