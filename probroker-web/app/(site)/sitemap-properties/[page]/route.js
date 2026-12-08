import { propertySitemapRows } from '@/lib/sitemapData';
import { buildUrlset } from '@/lib/sitemap';
import { SITE_URL } from '@/lib/config';

export const revalidate = 3600;

// /sitemap-properties/2.xml, /sitemap-properties/3.xml, ... (page 1 is /sitemap-properties.xml).
export async function GET(request, { params }) {
  const m = /^(\d+)\.xml$/.exec(params.page || '');
  const page = m ? parseInt(m[1], 10) : 0;
  if (page < 2) return new Response('Not found', { status: 404 });
  const rows = await propertySitemapRows(page);
  if (!rows.length) return new Response('Not found', { status: 404 });
  return new Response(buildUrlset(rows.map((p) => [`${SITE_URL}/property/${p.slug}/`, p.updatedAt])), {
    headers: { 'Content-Type': 'application/xml' },
  });
}
