'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import { markSpinSeen, readSpinWin, spinAllowed } from '@/lib/spinWin';
import SpinModal from './SpinModal';

// "Spin & Win" on /plans, when the spin popup is set to show on "Back on the plans page"
// (Admin > Subscription > Offer Popups). The first Back opens it, at most once every repeat_days
// per browser and never after a win. Review & Pay has its own trigger in CheckoutClient.

export default function SpinOffer() {
  const router = useRouter();
  const [offer, setOffer] = useState(null);
  const [open, setOpen] = useState(false);
  const ready = useRef(false); // allowed to show on this visit
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    let alive = true;
    clientFetchJson('/subscription/spin-offer')
      .then((r) => {
        const o = r?.data;
        if (!alive || !o || !o.show_on.includes('plans_back') || readSpinWin() || !spinAllowed(o.repeat_days)) return;
        setOffer(o);
        ready.current = true;
        // Extra history entry, so the first Back stays on the page and opens the popup.
        window.history.pushState({ ...(window.history.state || {}), pbSpin: true }, '', window.location.href);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const onPop = () => {
      if (!ready.current) return;
      ready.current = false;
      markSpinSeen();
      window.history.pushState({ ...(window.history.state || {}), pbSpin: true }, '', window.location.href);
      setOpen(true);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Closing without spinning: the visitor wanted to leave, so go back for real.
  const onClose = useCallback((won) => {
    setOpen(false);
    if (won) return;
    window.history.go(-2);
    setTimeout(() => { if (mounted.current) router.push('/'); }, 600);
  }, [router]);

  if (!open || !offer) return null;
  return (
    <SpinModal
      offer={offer}
      useText="Choose a plan"
      onUse={() => { setOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
      onClose={onClose}
    />
  );
}
