'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import { notifyCredits, useWebUser } from '@/lib/webUser';
import { openLogin } from '@/lib/loginModal';
import OfferCard from './OfferCard';
import { clearSpinWin, markSpinSeen, readSpinWin } from '@/lib/spinWin';
import SpinModal from './SpinModal';

// /plans/checkout: "Review & Pay" for one plan price. Coupons open in a "View all coupons" popup;
// "Continue to payment" opens Razorpay. Going back (arrow or browser back) or closing the payment
// window shows an exit popup once: the "Spin & Win" wheel if Admin set it for that moment, otherwise
// the "Just for you" timer offer (Admin > Subscription > Offer Popups).

const RZP_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
const rupee = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const discounted = (price, percent) => Math.max(0, Math.round(price * (100 - percent) / 100));
const months = (n) => `${n} month${n === 1 ? '' : 's'}`;

let rzpScript = null;
function loadRazorpay() {
  if (typeof window !== 'undefined' && window.Razorpay) return Promise.resolve(true);
  if (!rzpScript) {
    rzpScript = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = RZP_SRC;
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => { rzpScript = null; resolve(false); };
      document.body.appendChild(s);
    });
  }
  return rzpScript;
}

const Tick = ({ className = 'w-4 h-4' }) => (
  <svg className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="3" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
);
const TagIcon = ({ className = 'w-5 h-5' }) => (
  <svg className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5a1.99 1.99 0 011.41.59l7 7a2 2 0 010 2.82l-7 7a2 2 0 01-2.82 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z" /></svg>
);
const CloseIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
);

// Shared shell for the two popups: dark backdrop, Esc to close, no page scroll behind.
function Overlay({ onClose, children, labelledBy }) {
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/70 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={labelledBy} className="w-full sm:w-auto animate-fade-up" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  );
}

// "View all coupons": search box + the coupons Admin chose to list for this plan.
function CouponsModal({ planId, price, onApply, onClose }) {
  const [code, setCode] = useState('');
  const [coupons, setCoupons] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    let alive = true;
    clientFetchJson(`/subscription/coupons?planId=${encodeURIComponent(planId)}`)
      .then((r) => { if (alive) setCoupons(r?.data || []); })
      .catch(() => { if (alive) setCoupons([]); });
    return () => { alive = false; };
  }, [planId]);

  async function apply(raw) {
    const c = String(raw || '').trim().toUpperCase();
    if (!c) return;
    setBusy(c);
    setError('');
    const err = await onApply(c);
    setBusy('');
    if (err) setError(err);
    else onClose();
  }

  return (
    <Overlay onClose={onClose} labelledBy="coupons-title">
      <div className="w-full sm:w-[420px] max-h-[85vh] flex flex-col bg-[#15171f] text-white rounded-t-2xl sm:rounded-2xl border border-white/10 shadow-2xl">
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/10">
          <h2 id="coupons-title" className="text-xl font-bold text-white">Coupons</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 w-10 h-10 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10"><CloseIcon /></button>
        </div>
        <div className="p-6 overflow-y-auto">
          <form onSubmit={(e) => { e.preventDefault(); apply(code); }} className="flex items-center h-12 rounded-xl border border-white/20 focus-within:border-white/50 pl-4 pr-2">
            <input
              ref={inputRef}
              value={code}
              onChange={(e) => { setCode(e.target.value.toUpperCase()); setError(''); }}
              placeholder="Search for a coupon"
              aria-label="Coupon code"
              className="flex-1 min-w-0 bg-transparent text-sm uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal placeholder:text-white/40 focus:outline-none"
            />
            <button type="submit" disabled={!code.trim() || Boolean(busy)} className="px-3 py-1.5 text-sm font-bold text-white/80 hover:text-white disabled:text-white/30">
              {busy && busy === code.trim() ? '…' : 'Apply'}
            </button>
          </form>
          {error && <p className="text-sm text-red-400 mt-2">{error}</p>}

          {coupons && coupons.length > 0 && (
            <ul className="mt-5 space-y-3">
              {coupons.map((c) => (
                <li key={c.code} className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-primary/50 bg-primary/10 px-4 py-3">
                  <div className="min-w-0">
                    <div className="font-extrabold tracking-wide">{c.code}</div>
                    <div className="text-xs text-white/60">{c.discount_percent}% off · save {rupee(price - discounted(price, c.discount_percent))}</div>
                  </div>
                  <button type="button" onClick={() => apply(c.code)} disabled={Boolean(busy)} className="text-sm font-bold text-primary-300 hover:text-white disabled:opacity-50">
                    {busy === c.code ? '…' : 'Apply'}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {coupons && coupons.length === 0 && <p className="text-sm text-white/40 text-center py-10">Have a coupon code? Type it above.</p>}
        </div>
      </div>
    </Overlay>
  );
}

// "Just for you" offer popup: the admin's texts, theme and timer (OfferCard). Coupons don't stack:
// claiming replaces any coupon already applied, so the new price is the offer's % off the plan price.
function OfferModal({ offer, basePrice, total, onClaim, onDecline }) {
  const [left, setLeft] = useState(offer.timer_seconds || 60);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (left <= 0) onDecline('timeout'); }, [left, onDecline]);

  return (
    <Overlay onClose={() => onDecline('close')} labelledBy="offer-title">
      <OfferCard
        offer={offer}
        left={left}
        newTotal={discounted(basePrice, offer.discount_percent)}
        oldTotal={total}
        busy={busy}
        titleId="offer-title"
        onClaim={async () => { setBusy(true); await onClaim(); setBusy(false); }}
        onDecline={() => onDecline('declined')}
      />
    </Overlay>
  );
}

const longDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

// Shown on top of the success page as soon as the plan is active: what was bought, what was paid,
// and when it ends. Older API replies have no price / dates, so those come from the checkout itself.
function SuccessModal({ result, planPrice, onClose }) {
  const price = result.price ?? planPrice;
  const paid = result.amount ?? price;
  const off = Math.max(0, price - paid);
  const startAt = result.startAt || new Date().toISOString();
  const validTill = result.validTill
    || new Date(new Date(startAt).setMonth(new Date(startAt).getMonth() + result.months)).toISOString();
  const daysLeft = Math.max(0, Math.ceil((new Date(validTill) - Date.now()) / 86400000));

  const rows = [
    ['Plan', result.plan],
    ['Duration', months(result.months)],
    ['Contacts added', result.credits],
    ...(result.freeCredits !== undefined ? [['Total contacts in your account', result.freeCredits]] : []),
    ['Start date', longDate(startAt)],
    ['Expires on', `${longDate(validTill)} (${daysLeft} days left)`],
  ];
  const priceRows = [
    ['Plan price', rupee(price)],
    ...(off > 0 ? [[`Coupon${result.promoCode ? ` (${result.promoCode})` : ''}`, `−${rupee(off)}`, 'text-emerald-300']] : []),
  ];

  return (
    <Overlay onClose={onClose} labelledBy="success-title">
      <div className="w-full sm:w-[440px] max-h-[90vh] flex flex-col bg-[#15171f] text-white rounded-t-2xl sm:rounded-2xl border border-white/10 shadow-2xl">
        <div className="relative px-6 pt-7 pb-5 text-center border-b border-white/10">
          <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 w-10 h-10 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10"><CloseIcon /></button>
          <div className="relative w-14 h-14 mx-auto mb-3">
            <span className="absolute inset-0 rounded-full bg-emerald-400/30 animate-ring-out" />
            <span className="relative w-14 h-14 rounded-full bg-emerald-500 text-white flex items-center justify-center"><Tick className="w-7 h-7" /></span>
          </div>
          <h2 id="success-title" className="text-xl font-extrabold text-white">{result.free ? 'Plan activated!' : 'Payment successful!'}</h2>
          <p className="text-sm text-white/60 mt-1">Your <b className="text-white">{result.plan}</b> plan is now active.</p>
        </div>

        <div className="p-6 overflow-y-auto text-sm">
          <dl className="space-y-2.5">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4"><dt className="text-white/60">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>
            ))}
          </dl>

          <dl className="mt-5 pt-4 border-t border-dashed border-white/15 space-y-2.5">
            {priceRows.map(([k, v, cls]) => (
              <div key={k} className={`flex justify-between gap-4 ${cls || 'text-white/70'}`}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
            <div className="flex justify-between gap-4 pt-2 text-lg font-extrabold"><dt>Amount paid</dt><dd>{rupee(paid)}</dd></div>
          </dl>

          <div className="grid grid-cols-2 gap-3 mt-6">
            <Link href="/" className="h-11 rounded-lg bg-primary hover:bg-primary-600 font-bold flex items-center justify-center">Start searching</Link>
            <Link href="/my-contacts/" className="h-11 rounded-lg bg-white/10 hover:bg-white/20 font-bold flex items-center justify-center">My Contacts</Link>
          </div>
        </div>
      </div>
    </Overlay>
  );
}

// Between Razorpay closing after a payment and our server confirming it: can't be closed, so the
// user doesn't leave or pay again while the plan is being activated.
const noop = () => {};
function ProcessingModal() {
  return (
    <Overlay onClose={noop} labelledBy="processing-title">
      <div className="w-full sm:w-[380px] bg-[#15171f] text-white rounded-t-2xl sm:rounded-2xl border border-white/10 shadow-2xl px-6 py-9 text-center" aria-busy="true">
        <span className="block w-14 h-14 mx-auto mb-4 rounded-full border-4 border-white/15 border-t-primary animate-spin" aria-hidden="true" />
        <h2 id="processing-title" className="text-xl font-extrabold text-white">Payment is processing…</h2>
        <p className="text-sm text-white/60 mt-2">We are confirming your payment and activating your plan. Please don&apos;t close or refresh this page.</p>
      </div>
    </Overlay>
  );
}

export default function CheckoutClient({ plan, price }) {
  const router = useRouter();
  const user = useWebUser();
  const [promo, setPromo] = useState(null); // { code, discount_percent }
  const [couponsOpen, setCouponsOpen] = useState(false);
  const [offer, setOffer] = useState(null); // exit-offer coupon for this plan
  const [offerOpen, setOfferOpen] = useState(null); // 'back' | 'payment' while the popup shows
  const offerUsed = useRef(false);
  const [spin, setSpin] = useState(null); // active "Spin & Win" popup, if any
  const [spinOpen, setSpinOpen] = useState(null); // 'back' | 'payment' while the wheel shows
  const spinUsed = useRef(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [verifying, setVerifying] = useState(false); // "Payment is processing" popup

  const validTill = new Date(new Date().setMonth(new Date().getMonth() + price.duration_value))
    .toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const total = promo ? discounted(price.price, promo.discount_percent) : price.price;
  const couponOff = price.price - total;
  const mrpOff = price.mrp > price.price ? price.mrp - price.price : 0;

  // Resolves once both exit popups have loaded (or failed), so a Back pressed right after the page
  // opens waits for them instead of leaving without the offer.
  const offersLoaded = useRef(null);
  useEffect(() => {
    let alive = true;
    const a = clientFetchJson(`/subscription/exit-offer?planId=${encodeURIComponent(plan.id)}`)
      .then((r) => { if (alive) setOffer(r?.data || null); })
      .catch(() => {});
    const b = clientFetchJson('/subscription/spin-offer')
      .then((r) => { if (alive) setSpin(r?.data || null); })
      .catch(() => {});
    offersLoaded.current = Promise.all([a, b]).then(() => new Promise((r) => setTimeout(r, 50))); // + a tick to re-render
    loadRazorpay();
    return () => { alive = false; };
  }, [plan.id]);

  const applyCode = useCallback(async (code) => {
    try {
      const res = await clientFetchJson('/subscription/promo', {
        method: 'POST',
        body: JSON.stringify({ code, planId: plan.id }),
      });
      setPromo({ code: res.code, discount_percent: res.discount_percent });
      return '';
    } catch (err) {
      return err.message;
    }
  }, [plan.id]);

  // The offer shows once per visit, and only if it beats the coupon already applied.
  const offerWorth = offer && !offerUsed.current && !result && offer.discount_percent > (promo?.discount_percent || 0);
  const offerOnBack = Boolean(offerWorth && offer.on_back);
  const offerOnClose = Boolean(offerWorth && offer.on_payment_close);

  // Removing a coupon won in "Spin & Win" also forgets the win, so it isn't put back on the next
  // visit to this page. The wheel can come back later (once every repeat_days, set in Admin).
  function removePromo() {
    if (promo && readSpinWin()?.code === promo.code) clearSpinWin();
    setPromo(null);
  }

  // A coupon won in "Spin & Win" on /plans is applied on arrival (the API checks it again).
  useEffect(() => {
    const win = readSpinWin();
    if (win) applyCode(win.code).then((err) => { if (err) clearSpinWin(); });
  }, [applyCode]);
  const showOffer = useCallback((why) => {
    offerUsed.current = true;
    setOfferOpen(why);
  }, []);

  // Goes to the page before checkout. `steps`: history entries to go back (2 while the extra
  // entry added on arrival is current). If there is nothing to go back to (page opened directly),
  // we are still here a moment later, so go to /plans instead.
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const leaving = useRef(false); // set while we step back out, so the Back handler stays quiet
  const leave = useCallback((steps = 2) => {
    leaving.current = true;
    window.history.go(-steps);
    setTimeout(() => { if (mounted.current) router.push('/plans'); }, 600);
  }, [router]);

  // Which exit popup a moment ('back' | 'payment') gets: the spin wheel when Admin set it for that
  // moment, else the timer offer. On this page the wheel shows every time the user tries to leave
  // (once per page visit), so they get the chance to buy with it; the "how often" setting only limits
  // the plans page. Not while they hold an unused win (re-spinning for a bigger one).
  const spinFor = (moment) => Boolean(
    spin && !spinUsed.current && !result
    && spin.show_on.includes(moment === 'back' ? 'checkout_back' : 'payment_close')
    && !readSpinWin(),
  );
  const exitFor = (moment) => {
    if (spinFor(moment)) return 'spin';
    if (moment === 'back' ? offerOnBack : offerOnClose) return 'timer';
    return null;
  };
  const openExit = (kind, moment) => {
    if (kind === 'spin') {
      spinUsed.current = true;
      markSpinSeen();
      setSpinOpen(moment);
    } else {
      showOffer(moment);
    }
  };

  // Browser back: stay on the page once to show the exit popup.
  const offerRef = useRef({ exitFor, openExit });
  offerRef.current = { exitFor, openExit };
  useEffect(() => {
    window.history.pushState({ ...(window.history.state || {}), pbCheckout: true }, '', window.location.href);
    const onPop = async () => {
      if (leaving.current) return;
      // Stay on the page (put the extra entry back), wait for the offers if they are still loading
      // (max 2.5 s), then show the exit popup or really leave.
      window.history.pushState({ ...(window.history.state || {}), pbCheckout: true }, '', window.location.href);
      if (offersLoaded.current) await Promise.race([offersLoaded.current, new Promise((r) => setTimeout(r, 2500))]);
      const kind = offerRef.current.exitFor('back');
      if (kind) offerRef.current.openExit(kind, 'back');
      else leave(2);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function goBack() {
    if (offersLoaded.current) await Promise.race([offersLoaded.current, new Promise((r) => setTimeout(r, 2500))]);
    const kind = offerRef.current.exitFor('back');
    if (kind) offerRef.current.openExit(kind, 'back');
    else leave();
  }

  // Spin won here: keep whichever coupon is bigger (they don't stack), apply it, and pay.
  const bestWith = (win) => (promo && promo.discount_percent >= win.discount_percent ? promo : win);
  async function applySpinWin(win) {
    setSpinOpen(null);
    // onSpinWon already applied it; this only covers a coupon that failed there.
    const best = bestWith(win);
    if (best === win && promo?.code !== win.code) {
      const err = await applyCode(win.code);
      if (err) {
        setError(err);
        return;
      }
    }
    pay(best.code);
  }
  // As soon as the wheel stops, the bigger coupon is applied, so the price behind updates too.
  const onSpinWon = useCallback((win) => {
    if (!promo || win.discount_percent > promo.discount_percent) applyCode(win.code);
  }, [promo, applyCode]);
  const closeSpin = useCallback((won) => {
    const why = spinOpen;
    setSpinOpen(null);
    if (!won && why === 'back') leave();
  }, [spinOpen, leave]);

  // "Claim": apply the offer and go straight to the Razorpay payment window at the new price,
  // so the user doesn't have to press "Continue to payment" again.
  async function claimOffer() {
    const err = await applyCode(offer.code);
    setOfferOpen(null);
    if (err) {
      setError(err);
      return;
    }
    pay(offer.code);
  }

  const declineOffer = useCallback((how) => {
    const why = offerOpen;
    setOfferOpen(null);
    if (why === 'back' && how === 'declined') leave();
  }, [offerOpen, leave]);

  // code: the coupon to pay with. Passed in by claimOffer, because the promo it just set is not in
  // state yet on this render. loggedIn: true when called right after the login popup succeeded.
  async function pay(code = promo?.code || '', loggedIn = false) {
    if (!user && !loggedIn) {
      openLogin({ onSuccess: () => pay(code, true) });
      return;
    }
    setError('');
    setPaying(true);
    try {
      const order = await clientFetchJson('/subscription/order', {
        method: 'POST',
        body: JSON.stringify({ pricingId: price.id, promoCode: code }),
      });
      if (order.status === 'paid') { // a 100% coupon: already activated
        if (order.freeCredits !== undefined) notifyCredits(order.freeCredits);
        clearSpinWin();
        setResult(order);
        setPaying(false);
        return;
      }
      if (!(await loadRazorpay())) throw new Error('Could not load the payment window. Check your internet and try again.');

      const rzp = new window.Razorpay({
        key: order.keyId,
        order_id: order.razorpayOrderId,
        amount: order.amount,
        currency: order.currency,
        name: 'AllFlats',
        image: `${window.location.origin}/icon.png`,
        description: order.description,
        prefill: order.prefill,
        theme: { color: '#EA6A1F' },
        handler: async (resp) => {
          setPaying(true);
          setVerifying(true);
          try {
            const done = await clientFetchJson('/subscription/verify', { method: 'POST', body: JSON.stringify(resp) });
            if (done.freeCredits !== undefined) notifyCredits(done.freeCredits);
            clearSpinWin();
            setResult(done);
            window.scrollTo({ top: 0 });
          } catch (err) {
            setError(err.message);
          } finally {
            setVerifying(false);
            setPaying(false);
          }
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
            const kind = offerRef.current.exitFor('payment');
            if (kind) offerRef.current.openExit(kind, 'payment');
          },
        },
      });
      rzp.on('payment.failed', (resp) => {
        setError(resp?.error?.description || 'Payment failed. No money was taken; please try again.');
      });
      rzp.open();
    } catch (err) {
      setError(err.status === 401 ? 'Your login has expired. Please log in again.' : err.message);
      setPaying(false);
    }
  }

  return (
    <div className="relative bg-primary-900 text-white overflow-hidden -mb-16 pb-16 min-h-[70vh]">
      <div aria-hidden="true" className="pointer-events-none absolute -top-40 -right-40 w-[520px] h-[520px] rounded-full bg-primary/15 blur-3xl" />

      <div className="container-px relative py-8 md:py-12 max-w-5xl">
        {/* After a purchase only the details popup shows; closing it opens My Plan. */}
        {result ? null : (
          <>
            <div className="flex items-center gap-3 mb-6 md:mb-8">
              <button type="button" onClick={goBack} aria-label="Back" className="-ml-2 w-10 h-10 rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m6-7l-7 7 7 7" /></svg>
              </button>
              <h1 className="text-2xl md:text-3xl font-extrabold text-white">Review &amp; Pay</h1>
            </div>

            <div className="grid gap-5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] items-start">
              {/* Plan */}
              <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-xl font-bold text-white">{plan.name}</h2>
                      {plan.is_popular && <span className="text-[11px] font-bold bg-white/10 border border-white/10 rounded-md px-2 py-0.5">Popular</span>}
                    </div>
                    <p className="text-sm text-white/50 mt-1">{months(price.duration_value)} · Valid till {validTill}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-2xl font-extrabold">{rupee(price.price)}</div>
                    {mrpOff > 0 && <div className="text-sm text-white/40 line-through">{rupee(price.mrp)}</div>}
                  </div>
                </div>
                <ul className="mt-5 pt-4 border-t border-white/10 space-y-3">
                  <li className="flex items-start gap-3 text-sm text-white/90"><Tick className="w-4 h-4 mt-0.5 text-emerald-400" /><span><b>{price.credits}</b> contacts with zero brokerage</span></li>
                  {plan.features.map((f) => (
                    <li key={f.id} className="flex items-start gap-3 text-sm text-white/90"><Tick className="w-4 h-4 mt-0.5 text-emerald-400" />{f.title}</li>
                  ))}
                </ul>
              </section>

              <div className="space-y-5">
                {/* Coupons */}
                <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                  <h2 className="text-base font-bold text-white mb-3">Coupons</h2>
                  {promo ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-4 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-emerald-300"><TagIcon /></span>
                        <div className="min-w-0">
                          <div className="font-extrabold tracking-wide text-emerald-200">{promo.code}</div>
                          <div className="text-xs text-emerald-300/90">{promo.discount_percent}% off applied · you save {rupee(couponOff)}</div>
                        </div>
                      </div>
                      <button type="button" onClick={removePromo} disabled={paying} className="text-xs font-bold text-red-300 hover:text-red-200">Remove</button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => setCouponsOpen(true)} className="w-full flex items-center gap-3 rounded-xl px-1 py-2 text-left text-white/80 hover:text-white group">
                      <span className="text-white/50 group-hover:text-white"><TagIcon /></span>
                      <span className="flex-1 font-semibold">View all coupons</span>
                      <svg className="w-5 h-5 text-white/50" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                    </button>
                  )}
                </section>

                {/* Price details */}
                <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm">
                  <h2 className="text-base font-bold text-white mb-3">Price details</h2>
                  <div className="flex justify-between py-1.5 text-white/70">
                    <span>Plan price ({months(price.duration_value)})</span>
                    <span>{rupee(mrpOff ? price.mrp : price.price)}</span>
                  </div>
                  {mrpOff > 0 && (
                    <div className="flex justify-between py-1.5 text-emerald-300"><span>Discount</span><span>−{rupee(mrpOff)}</span></div>
                  )}
                  {couponOff > 0 && (
                    <div className="flex justify-between py-1.5 text-emerald-300"><span>Coupon ({promo.code})</span><span>−{rupee(couponOff)}</span></div>
                  )}
                  <div className="flex justify-between pt-3 mt-2 border-t border-dashed border-white/15 text-lg font-extrabold text-white">
                    <span>Total</span><span>{rupee(total)}</span>
                  </div>
                  {mrpOff + couponOff > 0 && <p className="text-xs font-semibold text-emerald-300 mt-2">You save {rupee(mrpOff + couponOff)} on this plan</p>}
                </section>

                {error && <p className="text-sm text-red-300">{error}</p>}

                <button type="button" onClick={() => pay()} disabled={paying || user === undefined} className="w-full h-14 rounded-xl bg-primary hover:bg-primary-600 font-bold text-white text-base transition-colors disabled:opacity-60">
                  {paying ? 'Please wait…' : !user ? 'Log in to continue' : total === 0 ? 'Activate plan' : `Continue to payment · ${rupee(total)}`}
                </button>
                <p className="text-xs text-white/40 text-center">
                  By continuing I agree to the <Link href="/terms/" className="underline hover:text-white/70">Terms &amp; Conditions</Link>
                  {user ? ` · Paying as +91 ${user.phone}` : ''}
                </p>
              </div>
            </div>
          </>
        )}
      </div>

      {verifying && <ProcessingModal />}
      {result && <SuccessModal result={result} planPrice={price.price} onClose={() => router.replace('/my-plan/')} />}
      {couponsOpen && <CouponsModal planId={plan.id} price={price.price} onApply={applyCode} onClose={() => setCouponsOpen(false)} />}
      {spinOpen && spin && (
        <SpinModal
          offer={spin}
          useText={(win) => `Pay ${rupee(discounted(price.price, bestWith(win).discount_percent))}`}
          wonNote="Applied to this order. Coupons don't add up: the bigger one is used."
          onWon={onSpinWon}
          onUse={applySpinWin}
          onClose={closeSpin}
        />
      )}
      {offerOpen && offer && <OfferModal offer={offer} basePrice={price.price} total={total} onClaim={claimOffer} onDecline={declineOffer} />}
    </div>
  );
}
