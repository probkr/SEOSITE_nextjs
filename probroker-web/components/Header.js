'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import HeaderSearch from './HeaderSearch';
import EditProfileModal from './auth/EditProfileModal';
import { useWebUser, logoutWebUser } from '@/lib/webUser';
import { openLogin } from '@/lib/loginModal';
import { CITIES, CITY_EVENT, CITY_STORAGE_KEY } from '@/lib/config';

// Solid call-to-action: the main thing an owner comes to do. White on the dark hero header.
const postBtnCls = (onDark) =>
  `hidden md:inline-flex items-center gap-1.5 h-10 pl-3 pr-1.5 rounded-full whitespace-nowrap shrink-0 text-sm font-bold shadow-sm transition-all hover:shadow-md hover:-translate-y-px active:translate-y-0 ${
    onDark ? 'bg-white text-primary hover:bg-primary-50' : 'bg-btn text-white hover:bg-btn-hover'
  }`;
const freeBadgeCls = 'ml-0.5 text-[10px] font-extrabold uppercase tracking-wider bg-accent text-gray-900 px-2 py-1 rounded-full leading-none';
const plusIcon = (
  <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);

const chevron = (
  <svg className="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.293l3.71-4.06a.75.75 0 111.08 1.04l-4.25 4.65a.75.75 0 01-1.08 0l-4.25-4.65a.75.75 0 01.02-1.06z" clipRule="evenodd" /></svg>
);

// Close a popover on outside click or Escape.
function useDismiss(ref, open, close) {
  useEffect(() => {
    if (!open) return;
    function onDocClick(e) {
      if (ref.current && !ref.current.contains(e.target)) close();
    }
    function onKey(e) {
      if (e.key === 'Escape') close();
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [ref, open, close]);
}

const PROFILE_LINKS = [
  { href: '/my-properties/', label: 'My Properties', icon: 'M3 12l9-9 9 9M5 10v10h14V10' },
  { href: '/my-requirements/', label: 'My Requirements', icon: 'M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z' },
  { href: '/my-contacts/', label: 'My Contacts', icon: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z' },
  { href: '/my-plan/', label: 'My Plan', icon: 'M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z' },
  { href: '/plans/', label: 'Plans & Pricing', icon: 'M5 3l3.5 4L12 3l3.5 4L19 3v12a2 2 0 01-2 2H7a2 2 0 01-2-2V3zm0 18h14' },
  { href: '/my-saved/', label: 'My Saved', icon: 'M12 20.5l-.73-.66C5.72 14.83 2.5 11.83 2.5 8.28 2.5 5.4 4.78 3.12 7.66 3.12c1.63 0 3.2.76 4.34 2.06a5.9 5.9 0 014.34-2.06c2.88 0 5.16 2.28 5.16 5.16 0 3.55-3.22 6.55-8.77 11.56l-.73.66z' },
  { href: '/post-property/', label: 'Post Property', icon: 'M12 4v16m8-8H4' },
  { href: '/contact/', label: 'Help & Support', icon: 'M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
];

const userIcon = (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
);

const initialsOf = (name = '') =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'U';

// Live contact-credit balance. Get Contact pushes the new number through useWebUser, so this
// drops as soon as a credit is spent, without a reload.
function CreditsBadge({ credits, onDark }) {
  const label = `${credits} free ${credits === 1 ? 'coin' : 'coins'} left`;
  const empty = credits === 0;
  // White pill: gold coin stack | number. The number turns red at zero; the label is in aria-label/title.
  return (
    <span
      role="status"
      aria-label={label}
      title={label}
      className={`inline-flex items-center gap-2 h-10 pl-2 pr-3.5 rounded-full border bg-white whitespace-nowrap shrink-0 text-sm text-gray-900 ${
        onDark ? 'border-white/60 shadow-[0_2px_12px_rgba(0,0,0,0.25)]' : 'border-gray-200 shadow-card'
      }`}
    >
      <CoinStackIcon className="w-7 h-7 shrink-0" />
      <span aria-hidden="true" className="w-px h-5 rounded-full bg-gray-300" />
      <span className={`text-base font-extrabold tabular-nums ${empty ? 'text-red-600' : ''}`}>{credits}</span>
    </span>
  );
}

// Three stacked gold coins with a front coin carrying a house mark.
function CoinStackIcon({ className = '' }) {
  // Coin layers in the back stack, bottom first: top-face y and the coin's thickness.
  const layers = [22, 17.5, 13];
  return (
    <svg className={className} viewBox="0 4 32 32" aria-hidden="true">
      {layers.map((y) => (
        <g key={y}>
          <path d={`M3 ${y}v3.2a8 3 0 0 0 16 0V${y}z`} fill="#D97706" />
          <ellipse cx="11" cy={y} rx="8" ry="3" fill="#FBBF24" stroke="#F59E0B" strokeWidth="0.6" />
          <ellipse cx="9.5" cy={y - 0.6} rx="3.5" ry="1" fill="#FDE68A" opacity="0.8" />
        </g>
      ))}
      <circle cx="22" cy="21.5" r="8" fill="#F59E0B" />
      <circle cx="22" cy="21.5" r="8" fill="none" stroke="#D97706" strokeWidth="0.8" />
      <circle cx="22" cy="21.5" r="6.1" fill="#FCD34D" />
      <path d="M17.6 18.6a5 5 0 0 1 4.4-2.7" fill="none" stroke="#FEF3C7" strokeWidth="1" strokeLinecap="round" />
      <path fill="#B45309" d="M22 18.1l-4 3.4h1.3v3.8h2v-2.4h1.4v2.4h2v-3.8H26z" />
    </svg>
  );
}

function ProfileMenu({ onDark }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const pathname = usePathname();
  const router = useRouter();
  const user = useWebUser();
  const [editing, setEditing] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(boxRef, open, close);
  // Logged in with only a mobile number: nudge them to add their name and email.
  const hasName = Boolean(user?.name && user.name !== 'User');
  const incomplete = Boolean(user && (!hasName || !user.email));
  const openEdit = () => { close(); setEditing(true); };

  // Navigating away should never leave the menu hanging open.
  useEffect(close, [pathname, close]);

  // Send people back to the page they were on after logging in.
  const nextQs = pathname && pathname !== '/' && !pathname.startsWith('/auth') ? `?next=${encodeURIComponent(pathname)}` : '';

  async function logout() {
    close();
    await logoutWebUser();
    router.refresh();
  }

  return (
    <div ref={boxRef} className="relative flex items-center gap-2">
      {user && user.freeCredits !== undefined && <CreditsBadge credits={user.freeCredits} onDark={onDark} />}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className={`flex items-center gap-1 h-10 pl-1 pr-1 sm:pr-2 rounded-full border transition-colors ${
          onDark
            ? 'text-white border-white/30 bg-white/10 hover:bg-white/20'
            : 'text-gray-700 border-gray-200 bg-white/60 hover:border-primary hover:text-primary'
        }`}
      >
        {user ? (
          <span className="relative w-8 h-8 rounded-full flex items-center justify-center bg-primary text-white text-xs font-bold">
            {initialsOf(user.name)}
            {incomplete && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 ring-2 ring-white" aria-label="Profile incomplete" />}
          </span>
        ) : (
          <span className={`w-8 h-8 rounded-full flex items-center justify-center ${onDark ? 'bg-white/20' : 'bg-primary-50 text-primary'}`}>
            {userIcon}
          </span>
        )}
        <span className={`hidden sm:inline transition-transform ${open ? 'rotate-180' : ''}`}>{chevron}</span>
      </button>

      {editing && user && <EditProfileModal user={user} onClose={() => setEditing(false)} />}
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-2 w-64 bg-white rounded-xl shadow-dropdown border border-gray-100 py-2 z-50">
          <div className="px-4 pt-2 pb-3 border-b border-gray-100">
            {user ? (
              <>
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-primary text-white text-sm font-bold flex items-center justify-center shrink-0">
                  {initialsOf(user.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-gray-900 truncate">Hello, {(hasName ? user.name : '').split(' ')[0] || 'there'}</div>
                  <div className="text-xs text-gray-500 truncate">+91 {user.phone}</div>
                  {user.email && <div className="text-[11px] text-gray-400 truncate">{user.email}</div>}
                </div>
                <button type="button" onClick={openEdit} role="menuitem" aria-label={incomplete ? 'Complete your profile' : 'Edit profile'} title={incomplete ? 'Complete your profile' : 'Edit profile'} className="relative w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-gray-400 hover:text-primary hover:bg-primary-50">
                  {incomplete && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-white" aria-hidden="true" />}
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536M9 13l6.232-6.232a2.5 2.5 0 113.536 3.536L12.536 16.536 8 18l1.464-4.536z" /></svg>
                </button>
              </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-full bg-primary-50 text-primary flex items-center justify-center shrink-0">{userIcon}</span>
                  <div>
                    <div className="text-sm font-bold text-gray-900">Hello, Guest</div>
                    <div className="text-xs text-gray-500">Manage your listings</div>
                  </div>
                </div>
                {/* Opens the login popup in place; the full /auth pages stay for direct links. */}
                <div className="grid grid-cols-2 gap-2 mt-3">
                  <button type="button" onClick={() => { close(); openLogin({ mode: 'login' }); }} role="menuitem" className="flex items-center justify-center h-10 rounded-lg bg-btn text-white text-sm font-semibold hover:bg-btn-hover transition-colors">
                    Log in
                  </button>
                  <button type="button" onClick={() => { close(); openLogin({ mode: 'signup' }); }} role="menuitem" className="flex items-center justify-center h-10 rounded-lg border border-primary/30 text-primary text-sm font-semibold hover:bg-primary-50 transition-colors">
                    Sign up
                  </button>
                </div>
              </>
            )}
          </div>
          <ul className="pt-1">
            {PROFILE_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  role="menuitem"
                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-primary-50 hover:text-primary"
                >
                  <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d={l.icon} /></svg>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          {user && (
            <button
              type="button"
              role="menuitem"
              onClick={openEdit}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-primary-50 hover:text-primary"
            >
              <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
              Edit Profile
            </button>
          )}
          {user && (
            <div className="mt-1 pt-1 border-t border-gray-100">
              <button
                type="button"
                role="menuitem"
                onClick={logout}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-red-50 hover:text-red-600"
              >
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                Log out
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const CATEGORY_SEG_RE = /^(residential|commercial)-property-for-(sale|rent)$/;
const isCitySlug = (s) => CITIES.some((c) => c.slug === s);

// Where the city sits in a URL, or null on pages that belong to no city (home, a property, ...).
// The three shapes are /{city}/..., /residential|commercial/{trans}/{city}/... and /societies/{city}/.
function cityRoute(pathname) {
  const segs = pathname.split('/').filter(Boolean);
  if (isCitySlug(segs[0])) return { segs, city: segs[0], kind: 'city' };
  if ((segs[0] === 'residential' || segs[0] === 'commercial') && isCitySlug(segs[2])) return { segs, city: segs[2], kind: 'category' };
  if (segs[0] === 'societies' && isCitySlug(segs[1])) return { segs, city: segs[1], kind: 'societies' };
  return null;
}

// The same kind of page for another city. Area and society parts are dropped: they belong to the
// old city. Returns null when the current page isn't about a city.
function pathForCity(pathname, slug) {
  const route = cityRoute(pathname);
  if (!route) return null;
  const { segs, kind } = route;
  if (kind === 'category') return `/${segs[0]}/${segs[1]}/${slug}/`;
  if (kind === 'societies') return `/societies/${slug}/`;
  const listing = segs.slice(1).find((s) => CATEGORY_SEG_RE.test(s));
  return listing ? `/${slug}/${listing}/` : `/${slug}/`;
}

// The city last picked in any CityPicker (they all broadcast CITY_EVENT), for the mobile menu links.
function useSelectedCity() {
  const [slug, setSlug] = useState(CITIES[0].slug);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(CITY_STORAGE_KEY);
      if (saved && isCitySlug(saved)) setSlug(saved);
    } catch {}
    const onChange = (e) => isCitySlug(e.detail) && setSlug(e.detail);
    window.addEventListener(CITY_EVENT, onChange);
    return () => window.removeEventListener(CITY_EVENT, onChange);
  }, []);
  return CITIES.find((c) => c.slug === slug) || CITIES[0];
}

// Heroicons (outline) paths for the menu.
const ICONS = {
  home: 'M3 12l9-9 9 9M5 10v10a1 1 0 001 1h3v-6h6v6h3a1 1 0 001-1V10',
  shop: 'M3 9l1.5-5h15L21 9M3 9h18M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0M5 12v9h14v-9M9 21v-5h6v5',
  societies: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  blog: 'M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z',
  about: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  plans: 'M5 3l3.5 4L12 3l3.5 4L19 3v12a2 2 0 01-2 2H7a2 2 0 01-2-2V3zm0 18h14',
  contact: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z',
};

const Icon = ({ d, className = 'w-5 h-5' }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
);

const MENU_LISTINGS = [
  { cat: 'residential', trans: 'sale', title: 'Buy', sub: 'Residential', icon: ICONS.home, tone: 'bg-primary-50 text-primary' },
  { cat: 'residential', trans: 'rent', title: 'Rent', sub: 'Residential', icon: ICONS.home, tone: 'bg-amber-50 text-amber-600' },
  { cat: 'commercial', trans: 'sale', title: 'Buy', sub: 'Commercial', icon: ICONS.shop, tone: 'bg-primary-50 text-primary' },
  { cat: 'commercial', trans: 'rent', title: 'Rent', sub: 'Commercial', icon: ICONS.shop, tone: 'bg-amber-50 text-amber-600' },
];

const MENU_LINKS = [
  { href: '/societies/', label: 'Societies', icon: ICONS.societies },
  { href: '/blog/', label: 'Blog', icon: ICONS.blog },
  { href: '/plans/', label: 'Plans', icon: ICONS.plans },
];

// Compact menu: the chosen city's four listing pages as tiles, then the other pages as icon shortcuts.
function MobileMenu({ withSearch }) {
  const city = useSelectedCity();
  return (
    <div
      className={`${withSearch ? '' : 'xl:hidden'} border-t border-gray-100 bg-white px-4 pt-3 pb-4 max-h-[calc(100dvh-4rem)] overflow-y-auto lg:absolute lg:right-4 lg:top-full lg:mt-2 lg:w-[24rem] lg:max-h-[calc(100vh-5.5rem)] lg:rounded-2xl lg:border lg:shadow-dropdown`}
    >
      <div className="sm:hidden mb-3"><CityPicker onDark={false} full /></div>

      <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2">
        Explore in <span className="text-primary">{city.name}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {MENU_LISTINGS.map((l) => (
          <Link
            key={`${l.cat}-${l.trans}`}
            href={`/${city.slug}/${l.cat}-property-for-${l.trans}/`}
            className="flex items-center gap-2.5 p-2.5 rounded-xl border border-gray-100 bg-gray-50/60 hover:border-primary/30 hover:bg-primary-50/50 active:scale-[0.98] transition-all"
          >
            <span className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center ${l.tone}`}>
              <Icon d={l.icon} />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block text-sm font-bold text-gray-900">{l.title}</span>
              <span className="block text-xs font-medium text-gray-500 truncate">{l.sub}</span>
            </span>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1 mt-3 pt-3 border-t border-gray-100">
        {MENU_LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="flex flex-col items-center gap-1.5 py-2 rounded-xl text-gray-600 hover:bg-gray-50 hover:text-primary transition-colors"
          >
            <span className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
              <Icon d={l.icon} />
            </span>
            <span className="text-xs font-semibold">{l.label}</span>
          </Link>
        ))}
      </div>

      {/* The header shows this button from md up, so the menu only needs it on phones. */}
      <Link href="/post-property/" className={`${postBtnCls(false)} !flex md:!hidden w-full justify-center !h-11 mt-3`}>
        {plusIcon}Post Property <span className={freeBadgeCls}>Free</span>
      </Link>
    </div>
  );
}

function CityPicker({ onDark, full = false }) {
  const pathname = usePathname();
  const router = useRouter();
  const [city, setCity] = useState(CITIES[0].slug);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(boxRef, open, close);

  const remember = useCallback((slug) => {
    setCity(slug);
    try { localStorage.setItem(CITY_STORAGE_KEY, slug); } catch {}
    window.dispatchEvent(new CustomEvent(CITY_EVENT, { detail: slug }));
  }, []);

  // On a city page the URL decides, so the picker can never disagree with the listings below it.
  // Everywhere else it shows the city picked last time.
  useEffect(() => {
    const route = cityRoute(pathname || '');
    if (route) {
      remember(route.city);
      return;
    }
    try {
      const saved = localStorage.getItem(CITY_STORAGE_KEY);
      if (saved && isCitySlug(saved)) setCity(saved);
    } catch {}
  }, [pathname, remember]);

  function choose(slug) {
    setOpen(false);
    remember(slug);
    const target = pathForCity(pathname || '', slug);
    if (!target || slug === cityRoute(pathname || '')?.city) return;
    // Filters carry over to the new city, except the locality (it belongs to the old city) and
    // the page number.
    const params = new URLSearchParams(window.location.search);
    params.delete('area');
    params.delete('page');
    const qs = params.toString();
    router.push(qs ? `${target}?${qs}` : target);
  }

  const current = CITIES.find((c) => c.slug === city) || CITIES[0];

  return (
    <div ref={boxRef} className={`relative ${full ? 'w-full' : ''}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Selected city: ${current.name}. Change city`}
        className={`flex items-center gap-1.5 h-10 px-3 rounded-lg text-sm font-semibold border transition-colors ${full ? 'w-full [&>span:last-child]:ml-auto' : ''} ${
          onDark
            ? 'text-white border-white/30 bg-white/10 hover:bg-white/20'
            : 'text-gray-700 border-gray-200 bg-white/60 hover:border-primary hover:text-primary'
        }`}
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
        {current.name}
        <span className={`transition-transform ${open ? 'rotate-180' : ''}`}>{chevron}</span>
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Choose city"
          className="absolute left-0 right-auto top-full mt-2 min-w-[200px] w-full bg-white rounded-xl shadow-dropdown border border-gray-100 py-2 z-50"
        >
          <li className="px-4 pb-1 text-xs uppercase tracking-wide text-gray-400 font-bold">Select City</li>
          {CITIES.map((c) => (
            <li key={c.slug}>
              <button
                type="button"
                role="option"
                aria-selected={c.slug === city}
                onClick={() => choose(c.slug)}
                className={`w-full flex items-center justify-between px-4 py-2.5 text-sm text-left hover:bg-primary-50 hover:text-primary ${
                  c.slug === city ? 'text-primary font-semibold' : 'text-gray-700'
                }`}
              >
                {c.name}
                {c.slug === city && (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Header({ settings } = {}) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const isHome = pathname === '/';
  // The homepage has its own hero search, and auth pages should stay free of distractions.
  const withSearch = !isHome && !pathname.startsWith('/auth');
  const headerRef = useRef(null);
  const closeMenu = useCallback(() => setOpen(false), []);
  useDismiss(headerRef, open, closeMenu);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Listing pages (they have the filter strip): the header slides away while scrolling down and
  // comes back on the first scroll up, so the filters get the screen. globals.css does the
  // moving off the html.header-hidden class; it never hides near the top or with the menu open.
  useEffect(() => {
    const root = document.documentElement;
    let lastY = window.scrollY;
    let hidden = false;
    let frame = 0;
    const setHidden = (next) => {
      if (next === hidden) return;
      hidden = next;
      root.classList.toggle('header-hidden', next);
    };
    function update() {
      frame = 0;
      const y = window.scrollY;
      const delta = y - lastY;
      if (open || y < 120 || !document.querySelector('.filter-strip')) {
        setHidden(false);
        lastY = y;
        return;
      }
      // Small jitters (trackpads, the address bar on phones) shouldn't flip it.
      if (Math.abs(delta) < 8) return;
      setHidden(delta > 0);
      lastY = y;
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      root.classList.remove('header-hidden');
    };
  }, [open, pathname]);

  // The homepage hero is now a light backdrop, so the header keeps its normal dark text everywhere.
  // Set this back to `isHome && !scrolled && !open` if the hero goes dark again.
  const onDark = false;
  const navHover = onDark ? 'hover:text-accent' : 'hover:text-primary';
  // At the top of the homepage the header is see-through, so the hero runs up behind it with no seam.
  const blendIntoHero = isHome && !scrolled && !open;

  return (
    <header
      ref={headerRef}
      className={`site-header sticky top-0 z-40 transition-[background-color,border-color,transform] duration-300 ${
        onDark
          ? 'backdrop-blur-md bg-white/5 border-b border-white/10'
          : blendIntoHero
            ? 'bg-transparent border-b border-transparent'
            : 'backdrop-blur-md bg-gradient-to-r from-primary-100/95 via-primary-50/90 to-primary-100/80 border-b border-primary-100 shadow-sm'
      }`}
    >
      {/* Same peach waves as the homepage hero, on every page. Clipped in its own layer so the
          header's dropdown menus can still hang below it. */}
      <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden transition-opacity duration-300 ${blendIntoHero ? 'opacity-0' : 'opacity-100'}`}>
        <svg className="absolute left-0 top-0 h-full w-72 md:w-[28rem]" viewBox="0 0 400 100" preserveAspectRatio="none" fill="none">
          <path className="fill-primary-200/40" d="M0 0H290C215 32 130 68 0 100Z" />
          <path className="fill-primary-200/40" d="M0 0H150C110 25 60 50 0 62Z" />
          <path className="stroke-primary-200" strokeWidth="1.5" vectorEffect="non-scaling-stroke" d="M0 118C130 82 240 36 360 0" />
        </svg>
        <div className="absolute -top-16 right-24 h-40 w-72 rounded-full bg-accent/15 blur-3xl" />
      </div>
      <div className="w-full px-4 md:px-6 lg:px-8 flex items-center justify-between h-16">
        <div className="flex items-center gap-3 md:gap-5">
          <Link
            href="/"
            aria-label="AllFlats home"
            className={`flex items-center gap-1 sm:gap-1.5 text-xl sm:text-2xl font-extrabold font-heading tracking-tight transition-colors ${
              onDark ? 'text-white' : 'text-primary'
            }`}
          >
            {/* AllFlats logo is fixed in code; the admin logo upload is no longer used here. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/brand/allflats-logo.png" alt="AllFlats" width={495} height={128} className="h-7 sm:h-9 w-auto" />
          </Link>
          {/* No room beside the credits on a phone, so it moves into the mobile menu below sm. */}
          <div className="hidden sm:block"><CityPicker onDark={onDark} /></div>
        </div>

        {withSearch && (
          <div className="header-search-slot hidden lg:block flex-1 min-w-0 max-w-xl mx-4 xl:mx-6">
            <HeaderSearch />
          </div>
        )}

        {/* Pages with the search box keep these links in the menu instead, so the header stays clean. */}
        <nav className={`hidden ${withSearch ? '' : 'xl:flex'} items-center gap-7 text-sm font-semibold transition-colors ${onDark ? 'text-white' : 'text-gray-700'}`}>
          <div className="relative group">
            <button className={`py-2 flex items-center gap-1 transition-colors ${navHover}`}>
              Residential
              {chevron}
            </button>
            <div className="absolute hidden group-hover:block bg-white text-gray-700 shadow-dropdown rounded-xl p-4 min-w-[260px] top-full left-0 border border-gray-100">
              {CITIES.map((c) => (
                <div key={c.slug} className="mb-2 last:mb-0">
                  <div className="text-xs uppercase tracking-wide text-gray-400 font-bold mb-1">{c.name}</div>
                  <Link className="block py-1 hover:text-primary" href={`/${c.slug}/residential-property-for-sale/`}>Buy Residential</Link>
                  <Link className="block py-1 hover:text-primary" href={`/${c.slug}/residential-property-for-rent/`}>Rent Residential</Link>
                </div>
              ))}
            </div>
          </div>
          <div className="relative group">
            <button className={`py-2 flex items-center gap-1 transition-colors ${navHover}`}>
              Commercial
              {chevron}
            </button>
            <div className="absolute hidden group-hover:block bg-white text-gray-700 shadow-dropdown rounded-xl p-4 min-w-[260px] top-full left-0 border border-gray-100">
              {CITIES.map((c) => (
                <div key={c.slug} className="mb-2 last:mb-0">
                  <div className="text-xs uppercase tracking-wide text-gray-400 font-bold mb-1">{c.name}</div>
                  <Link className="block py-1 hover:text-primary" href={`/${c.slug}/commercial-property-for-sale/`}>Buy Commercial</Link>
                  <Link className="block py-1 hover:text-primary" href={`/${c.slug}/commercial-property-for-rent/`}>Rent Commercial</Link>
                </div>
              ))}
            </div>
          </div>
          <Link href="/societies/" className={`transition-colors ${navHover}`}>Societies</Link>
          <Link href="/blog/" className={`transition-colors ${navHover}`}>Blog</Link>
          <Link href="/plans/" className={`transition-colors ${navHover}`}>Plans</Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/post-property/" className={postBtnCls(onDark)}>
            {plusIcon}Post Property <span className={freeBadgeCls}>Free</span>
          </Link>
          <ProfileMenu onDark={onDark} />
          <button
            className={`${withSearch ? '' : 'xl:hidden'} p-2 rounded-md ${onDark ? 'hover:bg-white/10' : 'hover:bg-gray-100'}`}
            aria-label="Toggle menu"
            onClick={() => setOpen((v) => !v)}
          >
            <svg className={`w-6 h-6 ${onDark ? 'text-white' : 'text-gray-700'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {open ? <path d="M6 6l12 12M6 18L18 6" strokeLinecap="round" /> : <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />}
            </svg>
          </button>
        </div>
      </div>

      {withSearch && (
        <div className="header-search-row lg:hidden px-4 pb-3">
          <HeaderSearch />
        </div>
      )}

      {open && <MobileMenu withSearch={withSearch} />}
    </header>
  );
}
