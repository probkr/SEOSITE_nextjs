'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import LogoMark from './LogoMark';

// App Router gives no visual cue between a click and the next page's server render, so a click
// on a slow route looks ignored. On every page change this shows a thin bar at the top at once,
// and a small "Loading…" popup if the page takes longer than POPUP_DELAY_MS (fast pages don't
// flash it). Both go away when the new URL commits.
// Starts on: internal link clicks, browser back/forward, and startNavigationProgress() calls.
const START_EVENT = 'pb:nav-start';
const GIVE_UP_MS = 20000;
const POPUP_DELAY_MS = 300;

// For router.push()/replace() callers, which don't go through an <a> click.
export function startNavigationProgress() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(START_EVENT));
}

// Runs on window, after React's handlers. Next <Link> calls preventDefault() on every click (it
// navigates itself), so that can't be used to skip clicks; buttons inside card links that must not
// navigate (Contact, Save) stop propagation, so their clicks never reach this listener.
function isInternalNavigation(e) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return false;
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin) return false;
  // Same page (or only the #hash differs): nothing will load.
  return url.pathname !== window.location.pathname || url.search !== window.location.search;
}

function Loader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState(null); // null = hidden, 0-100 otherwise
  const [popup, setPopup] = useState(false);
  const timers = useRef([]);
  const shownUrl = useRef('');
  shownUrl.current = `${pathname}?${searchParams?.toString() || ''}`;

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current.forEach(clearInterval);
    timers.current = [];
  };

  function start() {
    clearTimers();
    setProgress(8);
    // Ease towards 90% so the bar keeps moving however long the server takes.
    timers.current.push(setInterval(() => setProgress((p) => (p === null || p >= 90 ? p : p + (90 - p) * 0.12)), 200));
    timers.current.push(setTimeout(() => setPopup(true), POPUP_DELAY_MS));
    timers.current.push(setTimeout(done, GIVE_UP_MS));
  }

  function done() {
    clearTimers();
    setPopup(false);
    setProgress((p) => (p === null ? null : 100));
    timers.current.push(setTimeout(() => setProgress(null), 250));
  }

  useEffect(() => {
    const onClick = (e) => { if (isInternalNavigation(e)) start(); };
    // Back/forward: only when the address really changed. Pages that add a same-URL history entry
    // to catch Back (checkout, plans offers) fire popstate without a page change.
    const onPop = () => {
      const now = `${window.location.pathname}?${window.location.search.replace(/^\?/, '')}`;
      if (now !== shownUrl.current) start();
    };
    window.addEventListener('click', onClick);
    window.addEventListener('popstate', onPop);
    window.addEventListener(START_EVENT, start);
    return () => {
      window.removeEventListener('click', onClick);
      window.removeEventListener('popstate', onPop);
      window.removeEventListener(START_EVENT, start);
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The new URL has committed -- the page is on screen (or its loading skeleton is).
  useEffect(() => {
    done();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);

  if (progress === null) return null;
  return (
    <>
      <div className="fixed inset-x-0 top-0 z-[130] h-[3px] pointer-events-none" role="progressbar" aria-label="Loading page" aria-valuenow={Math.round(progress)}>
        <div
          className="h-full bg-gradient-to-r from-accent to-primary shadow-[0_0_8px_rgba(245,166,35,0.7)] transition-[width,opacity] duration-200 ease-out"
          style={{ width: `${progress}%`, opacity: progress === 100 ? 0 : 1 }}
        />
      </div>
      {popup && (
        <div className="fixed inset-0 z-[125] flex items-center justify-center bg-black/25 backdrop-blur-[2px] animate-fade-in" role="status" aria-live="polite">
          <div className="flex items-center gap-4 rounded-2xl bg-white px-6 py-4 shadow-2xl animate-pop-in">
            <span className="relative w-12 h-12 flex items-center justify-center">
              <span className="absolute inset-0 rounded-full border-[3px] border-primary-100" />
              <span className="absolute inset-0 rounded-full border-[3px] border-transparent border-t-primary border-r-primary animate-spin" />
              <LogoMark className="w-6 h-6" />
            </span>
            <div>
              <div className="text-sm font-bold text-gray-900">Loading…</div>
              <div className="text-xs text-gray-500">Just a moment</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function NavigationProgress() {
  // useSearchParams needs a Suspense boundary or it opts every page out of static rendering.
  return (
    <Suspense fallback={null}>
      <Loader />
    </Suspense>
  );
}
