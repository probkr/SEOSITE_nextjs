import { societySitemapRows } from '@/lib/sitemapData';
import { buildUrlset } from '@/lib/sitemap';
import { SITE_URL } from '@/lib/config';

export const revalidate = 3600;

export async function GET() {
  const rows = await societySitemapRows();
  const urls = rows.map((s) => [`${SITE_URL}/${s.citySlug}/${s.areaSlug}/${s.slug}/`, s.updatedAt]);
  return new Response(buildUrlset(urls), { headers: { 'Content-Type': 'application/xml' } });
}
