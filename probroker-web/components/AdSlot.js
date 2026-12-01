'use client';

import { useEffect, useState } from 'react';
import { API_URL } from '@/lib/config';

// Ads load in the browser, after the page: the server HTML search engines index has only
// property cards, and every visitor gets their own order of ads.

// One request per placement + city for the whole visit, shared by every slot on the page.
const loaded = new Map();

// Higher priority first; ads with the same priority in a random order for this visitor.
function shuffleByPriority(ads) {
  const groups = new Map();
  for (const ad of ads) {
    const p = Number(ad.priority) || 0;
    if (!groups.has(p)) groups.set(p, []);
    groups.get(p).push(ad);
  }
  return [...groups.keys()].sort((a, b) => b - a).flatMap((p) => {
    const g = groups.get(p);
    for (let i = g.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [g[i], g[j]] = [g[j], g[i]];
    }
    return g;
  });
}

function loadAds(placement, city) {
  const key = `${placement}|${city || ''}`;
  if (!loaded.has(key)) {
    const qs = new URLSearchParams({ placement });
    if (city) qs.set('city', city);
    const request = fetch(`${API_URL}/ads?${qs}`)
      .then((res) => (res.ok ? res.json() : { data: [] }))
      .then((r) => shuffleByPriority(Array.isArray(r?.data) ? r.data : []))
      .catch(() => {
        loaded.delete(key); // try again on the next page
        return [];
      });
    loaded.set(key, request);
  }
  return loaded.get(key);
}

function countClick(id) {
  try {
    const url = `${API_URL}/ads/${encodeURIComponent(id)}/click`;
    if (navigator.sendBeacon) navigator.sendBeacon(url);
    else fetch(url, { method: 'POST', keepalive: true }).catch(() => {});
  } catch (e) { /* never block the click */ }
}

/**
 * One ad in a list of property cards or a sidebar. Renders nothing when no ad is live there.
 * position: 'feed' (between property cards) or 'sidebar'; only ads of that type show (ads saved
 * without a type show in both).
 * slot: the ad's position in the list (0, 1, 2 ...); each slot shows the next ad in turn.
 * Negative slots count from the end (-1 = the last ad).
 * variant: 'row' next to row property cards, 'sidebar' for the right side, otherwise the grid card.
 */
export default function AdSlot({ placement = 'listing', city, slot = 0, position = 'feed', variant }) {
  const [ads, setAds] = useState(null);

  useEffect(() => {
    let alive = true;
    loadAds(placement, city).then((list) => { if (alive) setAds(list); });
    return () => { alive = false; };
  }, [placement, city]);

  const list = (ads || []).filter((a) => !a.positions?.length || a.positions.includes(position));
  if (list.length === 0) return null;
  const n = list.length;
  const ad = list[((slot % n) + n) % n];
  return <AdCard ad={ad} variant={variant || (position === 'sidebar' ? 'sidebar' : 'grid')} />;
}

// Picture shape per variant: a wide banner as tall as a row property card, a square for the
// sidebar. In a grid cell (any shape) the whole picture is shown, centred, without cropping.
const SHAPE = {
  row: 'aspect-[4/1]',
  sidebar: 'aspect-square',
  grid: 'h-full min-h-[220px]',
};

/**
 * The ad: only the admin's picture, and clicking anywhere on it opens the ad's link. It is not an
 * <a href>, so the link never shows on hover (browser status bar) and search engines don't follow
 * it. Another site opens in a new tab; a page on this site opens here. A small "Ad" tag on the
 * picture keeps it from passing for a listing.
 */
export function AdCard({ ad, variant = 'grid' }) {
  const name = ad.title || 'Sponsored';

  function open() {
    if (!ad.link_url) return;
    if (ad.id) countClick(ad.id);
    if (/^https?:\/\//i.test(ad.link_url)) {
      const w = window.open(ad.link_url, '_blank', 'noopener,noreferrer');
      if (w) w.opener = null;
    } else {
      window.location.assign(ad.link_url);
    }
  }

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => { if (e.key === 'Enter') open(); }}
      aria-label={`Sponsored: ${name}`}
      className={`group relative block w-full min-w-0 overflow-hidden rounded-xl border border-gray-100 bg-gray-50 shadow-card hover:shadow-float transition-shadow duration-300 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${SHAPE[variant] || SHAPE.grid}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={ad.image_url}
        alt={name}
        loading="lazy"
        className={`absolute inset-0 w-full h-full ${variant === 'grid' ? 'object-contain' : 'object-cover'} group-hover:scale-[1.02] transition-transform duration-500`}
      />
      <span className="absolute top-2 left-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">Ad</span>
    </div>
  );
}
