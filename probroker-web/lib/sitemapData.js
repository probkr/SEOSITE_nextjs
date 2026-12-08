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

export async function propertySitemapCount() {
  const r = await sitemapApi('/properties', { count: '1' });
  return Math.max(1, Math.ceil((r?.total || 0) / PROPERTIES_PER_SITEMAP));
}

export const propertySitemapRows = (page) =>
  sitemapApi('/properties', { page: String(page), limit: String(PROPERTIES_PER_SITEMAP) }).then((r) => r || []);

export const societySitemapRows = () => sitemapApi('/societies').then((r) => r || []);

// Page 1 keeps the URL already submitted to Search Console; the rest are /sitemap-properties/N.xml.
export const propertySitemapPath = (page) => (page === 1 ? '/sitemap-properties.xml' : `/sitemap-properties/${page}.xml`);
