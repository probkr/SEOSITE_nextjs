import { propertySitemapRows } from '@/lib/sitemapData';
import { buildUrlset } from '@/lib/sitemap';
import { SITE_URL } from '@/lib/config';

export const revalidate = 3600;

// First file of the property sitemap; the rest are served by sitemap-properties/[page].
export async function GET() {
  const rows = await propertySitemapRows(1);
  return new Response(buildUrlset(rows.map((p) => [`${SITE_URL}/property/${p.slug}/`, p.updatedAt])), {
    headers: { 'Content-Type': 'application/xml' },
  });
}
