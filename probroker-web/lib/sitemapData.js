import { API_URL } from '@/lib/config';

// Live property URLs are split into files of this many, listed in /sitemap.xml.
export const PROPERTIES_PER_SITEMAP = 5000;

async function sitemapApi(path, params) {
  const qs = params ? `?${new URLSearchParams(params)}` : '';
  try {
    const res = await fetch(`${API_URL}/sitemap${path}${qs}`, { next: { revalidate: 3600 } });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

// The checks below keep a bad response out of the sitemap: during a deploy the web can build
// against the previous API, which ignores ?count/?page and sends societies without slugs.
export async function propertySitemapCount() {
  const r = await sitemapApi('/properties', { count: '1' });
  const total = Number.isFinite(r?.total) ? r.total : 0;
  return Math.max(1, Math.ceil(total / PROPERTIES_PER_SITEMAP));
}

export const propertySitemapRows = (page) =>
  sitemapApi('/properties', { page: String(page), limit: String(PROPERTIES_PER_SITEMAP) })
    .then((r) => (Array.isArray(r) ? r.filter((p) => p?.slug).slice(0, PROPERTIES_PER_SITEMAP) : []));

export const societySitemapRows = () =>
  sitemapApi('/societies').then((r) => (Array.isArray(r) ? r.filter((s) => s?.slug && s.citySlug && s.areaSlug) : []));

// Page 1 keeps the URL already submitted to Search Console; the rest are /sitemap-properties/N.xml.
export const propertySitemapPath = (page) => (page === 1 ? '/sitemap-properties.xml' : `/sitemap-properties/${page}.xml`);
