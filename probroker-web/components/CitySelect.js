'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { CITIES } from '@/lib/config';
import { cityRoute, rememberCity, shortCityName, urlForCity } from '@/lib/cityRoute';
import { startNavigationProgress } from '@/components/NavigationProgress';

// City picker at the start of the listing filter strip's search box. The button shows a short
// name ("Ahmed.") to save room; the list shows full names. Picking one opens the same listing
// page for that city, keeping the filters (except the locality and page).
export default function CitySelect({ className = '' }) {
  const pathname = usePathname() || '';
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const listRef = useRef(null);

  const slug = cityRoute(pathname)?.city || CITIES[0].slug;
  const current = CITIES.find((c) => c.slug === slug) || CITIES[0];

  // The page's city is the one the visitor is browsing: keep the header menu and home search in step.
  useEffect(() => { rememberCity(slug); }, [slug]);

  // The list is portalled with position:fixed, so the strip's sideways scroll can't clip it.
  useEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 6, left: Math.max(8, r.left) });
    };
    const onDoc = (e) => {
      if (btnRef.current?.contains(e.target) || listRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    place();
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  function choose(next) {
    setOpen(false);
    rememberCity(next);
    const url = urlForCity(pathname, window.location.search, next);
    if (!url) return;
    startNavigationProgress();
    router.push(url);
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`City: ${current.name}. Change city`}
        title={current.name}
        className={`shrink-0 inline-flex items-center gap-1 h-9 pl-2.5 pr-2 rounded-l-lg border border-r-0 border-gray-200 bg-white text-sm font-semibold text-gray-800 hover:text-primary transition-colors ${className}`}
      >
        <svg className="w-3.5 h-3.5 text-primary" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
        {shortCityName(current.name)}
        <svg className={`w-3.5 h-3.5 opacity-60 transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" /></svg>
      </button>
      {open && createPortal(
        <ul
          ref={listRef}
          role="listbox"
          aria-label="Choose city"
          className="fixed z-50 min-w-[180px] bg-white border border-gray-100 rounded-xl shadow-float p-1.5"
          style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? 'visible' : 'hidden' }}
        >
          {CITIES.map((c) => (
            <li key={c.slug}>
              <button
                type="button"
                role="option"
                aria-selected={c.slug === slug}
                onClick={() => choose(c.slug)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm text-left transition-colors ${c.slug === slug ? 'bg-primary-50 text-primary font-medium' : 'text-gray-700 hover:bg-gray-50'}`}
              >
                {c.name}
                {c.slug === slug && (
                  <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M16.7 5.3a1 1 0 010 1.4l-8 8a1 1 0 01-1.4 0l-4-4a1 1 0 111.4-1.4L8 12.58l7.3-7.3a1 1 0 011.4 0z" clipRule="evenodd" /></svg>
                )}
              </button>
            </li>
          ))}
        </ul>,
        document.body,
      )}
    </>
  );
}
