import { fmtPrice, formatDate } from '@/lib/format';

// Shared by the dashboard (server) and ApprovalQueue (client): pure functions only.

const cap = (s = '') => s.charAt(0).toUpperCase() + s.slice(1);
const nf = (n) => Number(n || 0).toLocaleString('en-IN');

// "3 BHK flat, Shaligram Lakeview" | "Office, 1,200 sq ft" | "Shop, Individual Godown"
export function listingTitle(p = {}) {
  const type = (p.propertyType || 'property').toLowerCase();
  if (p.bhk) return `${p.bhk} BHK ${type}${p.premiseName ? `, ${p.premiseName}` : ''}`;
  if (p.sqft) return `${cap(type)}, ${nf(p.sqft)} sq ft`;
  return `${cap(type)}${p.premiseName ? `, ${p.premiseName}` : ''}`;
}

// "Bopal, Ahmedabad · Sell · Owner listing"
export function listingMeta(p = {}) {
  const place = [p.areaName, p.cityName].filter(Boolean).join(', ');
  const deal = p.transactionType === 'rent' ? 'Rent' : 'Sell';
  const who = p.listingType === 'owner' ? 'Owner listing' : p.listingType ? cap(p.listingType) : '';
  return [place, deal, who].filter(Boolean).join(' · ');
}

// "₹82 Lac" | "₹22,000/mo"
export function listingPrice(p = {}) {
  const v = fmtPrice(p.price);
  if (!v) return '—';
  return p.transactionType === 'rent' ? `${v}/mo` : v;
}

export const isCommercial = (p = {}) => p.category === 'commercial' || ['office', 'shop', 'showroom', 'warehouse', 'godown'].includes((p.propertyType || '').toLowerCase());

export function timeAgo(iso) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (Number.isNaN(s)) return '';
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) { const h = Math.floor(s / 3600); return `${h} hour${h > 1 ? 's' : ''} ago`; }
  if (s < 172800) return 'Yesterday';
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} days ago`;
  return formatDate(iso);
}
