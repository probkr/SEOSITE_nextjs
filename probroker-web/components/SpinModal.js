'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { clientFetchJson } from '@/lib/api';
import { saveSpinWin } from '@/lib/spinWin';
import SpinCard, { wheelSlices } from './SpinCard';

// The "Spin & Win" popup: the wheel, the spin itself and the result. Used on /plans (SpinOffer)
// and on /plans/checkout (CheckoutClient). The server picks the prize (POST /subscription/spin);
// the wheel then turns to land on it. The win is saved for checkout (lib/spinWin).
//
// useText: the button after winning ("Choose a plan" / "Pay ₹X").
// onWon(win): right after the wheel stops. onUse(win): that button.
// onClose(won, win): X, Esc or backdrop; won = whether they already spun.
export default function SpinModal({ offer, useText = 'Choose a plan', wonNote, onWon, onUse, onClose }) {
  const [state, setState] = useState('idle'); // idle | spinning | won
  const [rotation, setRotation] = useState(0);
  const [duration, setDuration] = useState(0);
  const [win, setWin] = useState(null); // { code, discount_percent }
  const [winSlice, setWinSlice] = useState(-1);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const close = useCallback(() => { if (state !== 'spinning') onClose(state === 'won', win); }, [state, onClose, win]);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [close]);

  async function spin() {
    setError('');
    setState('spinning');
    let res;
    try {
      res = await clientFetchJson('/subscription/spin', { method: 'POST', body: JSON.stringify({ id: offer.id }) });
    } catch (e) {
      setError(e.message);
      setState('idle');
      return;
    }
    // Turn the wheel 6 full rounds and stop with one of the prize's slices under the pointer.
    // Slice k sits under the pointer when the wheel is at -k * step degrees.
    const n = offer.options.length;
    const total = wheelSlices(n);
    const step = 360 / total;
    const matches = Array.from({ length: total }, (_, k) => k).filter((k) => k % n === res.index);
    const k = matches[Math.floor(Math.random() * matches.length)];
    const jitter = (Math.random() - 0.5) * step * 0.6; // not always dead centre
    const target = ((-k * step + jitter) % 360 + 360) % 360;
    const now = ((rotation % 360) + 360) % 360;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const secs = reduced ? 0.6 : 5;
    setDuration(secs);
    setRotation(rotation + 360 * 6 + ((target - now + 360) % 360));
    await new Promise((r) => setTimeout(r, secs * 1000 + 200));
    const won = { code: res.code, discount_percent: res.discount_percent };
    saveSpinWin(won.code, won.discount_percent);
    if (onWon) onWon(won);
    if (mounted.current) {
      setWinSlice(k);
      setWin(won);
      setState('won');
    }
  }

  const label = typeof useText === 'function' ? (win ? useText(win) : '') : useText;
  return createPortal(
    <div className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-black/70 sm:p-4" onClick={close}>
      <div role="dialog" aria-modal="true" aria-labelledby="spin-title" className="w-full sm:w-auto animate-pop-in" onClick={(e) => e.stopPropagation()}>
        <SpinCard
          offer={offer}
          rotation={rotation}
          duration={duration}
          state={state}
          wonPercent={win?.discount_percent}
          winSlice={winSlice}
          useText={label}
          {...(wonNote ? { wonNote } : {})}
          titleId="spin-title"
          onSpin={spin}
          onUse={() => onUse(win)}
          onClose={state === 'spinning' ? undefined : close}
        />
        {error && <p className="text-center text-sm text-red-300 bg-black/60 rounded-b-xl py-2">{error}</p>}
      </div>
    </div>,
    document.body,
  );
}
