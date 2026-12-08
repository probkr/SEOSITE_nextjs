import { SITE_URL } from '@/lib/config';
import { propertySitemapCount, propertySitemapPath } from '@/lib/sitemapData';

export const revalidate = 3600;

export async function GET() {
  const today = new Date().toISOString().slice(0, 10);
  const files = ['/sitemap-pages.xml'];
  const propertyFiles = await propertySitemapCount();
  for (let p = 1; p <= propertyFiles; p += 1) files.push(propertySitemapPath(p));
  files.push('/sitemap-societies.xml', '/sitemap-areas.xml', '/sitemap-blogs.xml', '/sitemap-listings.xml');

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  for (const f of files) xml += `  <sitemap><loc>${SITE_URL}${f}</loc><lastmod>${today}</lastmod></sitemap>\n`;
  xml += '</sitemapindex>';
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
}
