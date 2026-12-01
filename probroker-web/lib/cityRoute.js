import { CITIES, CITY_EVENT, CITY_STORAGE_KEY } from './config';

// Where the city sits in a page URL, shared by the header menu and the city dropdown in the
// listing filter strip (CitySelect).

const CATEGORY_SEG_RE = /^(residential|commercial)-property-for-(sale|rent)$/;
export const isCitySlug = (s) => CITIES.some((c) => c.slug === s);

// Where the city sits in a URL, or null on pages that belong to no city (home, a property, ...).
// The three shapes are /{city}/..., /residential|commercial/{trans}/{city}/... and /societies/{city}/.
export function cityRoute(pathname) {
  const segs = pathname.split('/').filter(Boolean);
  if (isCitySlug(segs[0])) return { segs, city: segs[0], kind: 'city' };
  if ((segs[0] === 'residential' || segs[0] === 'commercial') && isCitySlug(segs[2])) return { segs, city: segs[2], kind: 'category' };
  if (segs[0] === 'societies' && isCitySlug(segs[1])) return { segs, city: segs[1], kind: 'societies' };
  return null;
}

// The same kind of page for another city. Area and society parts are dropped: they belong to the
// old city. Returns null when the current page isn't about a city.
export function pathForCity(pathname, slug) {
  const route = cityRoute(pathname);
  if (!route) return null;
  const { segs, kind } = route;
  if (kind === 'category') return `/${segs[0]}/${segs[1]}/${slug}/`;
  if (kind === 'societies') return `/societies/${slug}/`;
  const listing = segs.slice(1).find((s) => CATEGORY_SEG_RE.test(s));
  return listing ? `/${slug}/${listing}/` : `/${slug}/`;
}

// Saves the picked city and tells every city-aware part of the page (header menu, home search).
export function rememberCity(slug) {
  try { localStorage.setItem(CITY_STORAGE_KEY, slug); } catch {}
  window.dispatchEvent(new CustomEvent(CITY_EVENT, { detail: slug }));
}

// The URL to open for another city, keeping the filters except the locality (it belongs to the
// old city) and the page number. Null when nothing should change.
export function urlForCity(pathname, search, slug) {
  const target = pathForCity(pathname || '', slug);
  if (!target || slug === cityRoute(pathname || '')?.city) return null;
  const params = new URLSearchParams(search);
  params.delete('area');
  params.delete('page');
  const qs = params.toString();
  return qs ? `${target}?${qs}` : target;
}

// "Ahmedabad" -> "Ahmed.", "Pune" -> "Pune": short enough for the filter strip.
export const shortCityName = (name, max = 5) => (name.length > max + 1 ? `${name.slice(0, max)}.` : name);
