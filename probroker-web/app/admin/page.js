import { adminFetchJson } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import StatCard from '@/components/admin/StatCard';
import AdminIcon from '@/components/admin/AdminIcon';
import ApprovalQueue from '@/components/admin/ApprovalQueue';
import TrendChart, { TrendLegend, TREND_COLORS } from '@/components/admin/TrendChart';
import { listingTitle, listingMeta, listingPrice, isCommercial, timeAgo } from '@/components/admin/dashboardFormat';

export const dynamic = 'force-dynamic';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';
const nf = (n) => Number(n || 0).toLocaleString('en-IN');

const PILL = {
  amber: 'bg-amber-50 text-amber-800',
  blue: 'bg-blue-50 text-blue-700',
  green: 'bg-emerald-50 text-emerald-700',
  gray: 'bg-slate-100 text-slate-600',
};
function Pill({ tone = 'gray', children }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${PILL[tone]}`}>{children}</span>;
}

// Decorative initials avatar; the colour comes from the name so it stays the same per person.
const AVATAR = ['bg-teal-50 text-teal-700', 'bg-amber-50 text-amber-700', 'bg-blue-50 text-blue-700', 'bg-violet-50 text-violet-700', 'bg-rose-50 text-rose-700'];
function Avatar({ name = '' }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  const hash = [...name].reduce((h, c) => h + c.charCodeAt(0), 0);
  return <span className={`grid place-items-center w-10 h-10 rounded-full text-[13px] font-semibold shrink-0 ${AVATAR[hash % AVATAR.length]}`}>{initials}</span>;
}

// Section card. id is the jump target used by the sidebar (see dashboardSections.js);
// scroll-mt keeps the heading clear of the fixed top bar.
function Card({ id, title, badge, subtitle, action, children, className = '', bodyClass = '' }) {
  return (
    <section id={id} className={`scroll-mt-24 bg-white rounded-xl border border-slate-200 overflow-hidden ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-3">
        <div>
          <h3 className="flex items-center gap-2.5 font-semibold text-slate-900 text-[17px]">{title}{badge}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

function ViewAll({ href, children = 'View all' }) {
  return <a href={href} className="text-sm font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap">{children}</a>;
}

function Empty({ icon, text, cta }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4">
      <span className="text-slate-300 mb-2"><AdminIcon name={icon} className="w-7 h-7" /></span>
      <div className="text-sm text-slate-500">{text}</div>
      {cta}
    </div>
  );
}

// One-hue share bar with the number and percent as text, so it needs no colour legend.
function ShareRow({ label, count, total, max }) {
  const pct = total ? Math.round((count / total) * 100) : 0;
  const width = max ? (count / max) * 100 : pct;
  return (
    <div title={`${label}: ${nf(count)}${total ? ` (${pct}%)` : ''}`}>
      <div className="flex items-baseline justify-between text-[13px] mb-1.5">
        <span className="text-slate-600">{label}</span>
        <span className="text-slate-900 font-medium tabular-nums">
          {nf(count)}{total ? <span className="text-slate-400 font-normal text-xs"> · {pct}%</span> : null}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${width}%`, background: TREND_COLORS.listings }} />
      </div>
    </div>
  );
}

const ACTIONS = [
  { href: '/admin/listings?action=add', label: 'Add property', desc: 'Create a new listing', icon: 'plus' },
  { href: '/admin/import', label: 'Import data', desc: 'Excel or CSV upload', icon: 'upload' },
  { href: '/admin/areas?action=add', label: 'Add area', desc: 'New locality in a city', icon: 'pin' },
  { href: '/admin/societies?action=add', label: 'Add society', desc: 'Project or building', icon: 'society' },
];

export default async function AdminDashboardPage() {
  let stats = {};
  try {
    stats = (await adminFetchJson('/admin/dashboard')) || {};
  } catch (e) {
    stats = { error: e.message };
  }

  const {
    total_listings = 0, total_properties = 0, pending_approvals = 0, pending_listings = 0, pending_owner_listings = 0,
    sold_listings = 0, rented_listings = 0, verified_listings = 0, new_listings_week = 0,
    total_inquiries = 0, inquiries_week = 0,
    total_cities = 0, total_areas = 0, total_societies = 0,
    blog_published = 0, blog_draft = 0, revenue_total = 0, paid_orders = 0,
    by_transaction = {}, by_category = {}, by_city = [],
    listing_trend = [], inquiry_trend = [],
    recent_properties = [], recent_inquiries = [], recent_owner_listings = [],
  } = stats;

  const trendSeries = [
    { key: 'listings', label: 'Listings added', color: TREND_COLORS.listings, data: listing_trend },
    { key: 'inquiries', label: 'Inquiries', color: TREND_COLORS.inquiries, data: inquiry_trend },
  ];
  const cityMax = Math.max(1, ...by_city.map((c) => c.count));

  return (
    <div className="space-y-5">
      {stats.error && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl text-sm">
          <strong className="font-semibold">Could not load dashboard data.</strong> {stats.error}
        </div>
      )}

      {/* Overview */}
      <div id="overview" className="scroll-mt-24 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard icon="building" label="Active listings" value={nf(total_listings)} href="/admin/listings?status=active"
            sub={`+${nf(new_listings_week)} in the last 7 days`} />
          <StatCard icon="hourglass" label="Awaiting review" value={nf(pending_approvals)} href="/admin/owner-listings"
            sub={`${nf(pending_owner_listings)} owner submissions · ${nf(pending_listings)} pending`} />
          <StatCard icon="inbox" label="Inquiries" value={nf(total_inquiries)} href="/admin/inquiries"
            sub={`+${nf(inquiries_week)} in the last 7 days`} />
          <StatCard icon="rupee" label="Subscription revenue" value={formatPrice(revenue_total) || '₹0'} href="/admin/paid-users"
            sub={`${nf(paid_orders)} paid orders`} />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-px bg-slate-200 rounded-xl border border-slate-200 overflow-hidden">
          {[
            { label: 'Cities', value: nf(total_cities), href: '/admin/cities' },
            { label: 'Areas', value: nf(total_areas), href: '/admin/areas' },
            { label: 'Societies', value: nf(total_societies), href: '/admin/societies' },
            { label: 'Verified listings', value: nf(verified_listings), href: '/admin/listings?verified=true' },
            { label: 'Sold / Rented', value: `${nf(sold_listings)} / ${nf(rented_listings)}`, href: '/admin/listings' },
            { label: blog_draft ? `Blog posts · ${nf(blog_draft)} drafts` : 'Blog posts', value: nf(blog_published), href: '/admin/blog' },
          ].map((s) => (
            <a key={s.href + s.label} href={s.href} className="bg-white px-4 py-3 hover:bg-slate-50">
              <div className="text-base font-semibold text-slate-900 tabular-nums">{s.value}</div>
              <div className="text-xs text-slate-500 truncate">{s.label}</div>
            </a>
          ))}
        </div>
      </div>

      {/* Trend + quick actions */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card id="trends" title="Listings vs inquiries" subtitle={`Weekly, last ${listing_trend.length || 12} weeks`}
          action={<TrendLegend series={trendSeries} />} className="xl:col-span-2" bodyClass="px-3 pb-3">
          <TrendChart series={trendSeries} />
        </Card>

        <Card id="quick-actions" title="Quick actions" bodyClass="px-5 pb-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2 gap-3">
            {ACTIONS.map((a) => (
              <a key={a.href} href={a.href}
                className="group flex items-center gap-3.5 rounded-xl border border-slate-200 p-3.5 hover:border-teal-200 hover:bg-teal-50/40 transition-colors">
                <span className="grid place-items-center w-10 h-10 rounded-lg bg-teal-50 text-teal-700 shrink-0 group-hover:bg-teal-100">
                  <AdminIcon name={a.icon} className="w-5 h-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-semibold text-slate-900">{a.label}</span>
                  <span className="block text-[13px] text-slate-500 leading-snug">{a.desc}</span>
                </span>
              </a>
            ))}
          </div>
        </Card>
      </div>

      {/* Approval queue (left) + recent properties (right), one row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card id="approval-queue" title="Approval queue"
          badge={pending_owner_listings ? <Pill tone="amber">{nf(pending_owner_listings)} pending</Pill> : null}
          action={<ViewAll href="/admin/owner-listings">Review all</ViewAll>}>
          <ApprovalQueue items={recent_owner_listings} />
        </Card>


        <Card id="recent-properties" title="Recent properties"
          badge={<Pill>{nf(total_properties)} total</Pill>}
          action={<ViewAll href="/admin/listings" />}>
          {recent_properties.length ? (
            <ul className="mx-5 mb-2 divide-y divide-slate-100 border-t border-slate-100">
              {recent_properties.map((p) => (
                <li key={p.propertyId}>
                  <a href={`/admin/listings/${p.propertyId}/edit`} className="group flex items-center gap-3 py-2.5">
                    <span className="grid place-items-center w-8 h-8 rounded-lg bg-teal-50 text-teal-700 shrink-0">
                      <AdminIcon name={isCommercial(p) ? 'office' : 'home'} className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-medium text-slate-900 truncate group-hover:text-teal-800">{listingTitle(p)}</span>
                        {p.status && p.status !== 'active' && <Pill tone={p.status === 'pending' ? 'amber' : 'gray'}>{p.status}</Pill>}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{listingMeta(p)}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[13px] font-semibold text-slate-900 tabular-nums">{listingPrice(p)}</div>
                      <div className="text-[11px] text-slate-500">{timeAgo(p.createdAt)}</div>
                    </div>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <Empty icon="building" text="No properties yet" cta={<a href="/admin/import" className="mt-3 text-sm text-teal-700 hover:underline">Import your first listings</a>} />
          )}
        </Card>

      </div>

      {/* Recent inquiries + listing mix + top cities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
        <Card id="recent-inquiries" title="Recent inquiries" action={<ViewAll href="/admin/inquiries" />}>
          {recent_inquiries.length ? (
            <ul className="mx-5 mb-2 divide-y divide-slate-100 border-t border-slate-100">
              {recent_inquiries.map((inq, i) => {
                const isNew = Date.now() - new Date(inq.createdAt).getTime() < 86400000;
                const about = inq.property
                  ? [listingTitle(inq.property).split(',')[0], inq.property.areaName].filter(Boolean).join(', ')
                  : 'General enquiry';
                return (
                  <li key={inq.id || i} className="flex items-center gap-3.5 py-4">
                    <Avatar name={inq.name} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[15px] font-medium text-slate-900 truncate">{inq.name}</div>
                      <div className="text-[13px] text-slate-500 mt-0.5 truncate">
                        {about} · <a href={`tel:${inq.phone}`} className="hover:text-teal-700">{inq.phone}</a>
                      </div>
                    </div>
                    <div className="text-right shrink-0 space-y-1">
                      {inq.phoneVerified
                        ? <Pill tone="green">Verified</Pill>
                        : isNew ? <Pill tone="blue">New</Pill> : null}
                      <div className="text-xs text-slate-500">{timeAgo(inq.createdAt)}</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty icon="inbox" text="No inquiries yet" />
          )}
        </Card>

        <Card id="listing-mix" title="Listing mix" subtitle="Active listings" bodyClass="px-5 pb-5 space-y-5">
          <div className="space-y-3">
            <div className="text-[11px] uppercase tracking-wide text-slate-400">Transaction</div>
            <ShareRow label="For sale" count={by_transaction.buy || 0} total={total_listings} />
            <ShareRow label="For rent" count={by_transaction.rent || 0} total={total_listings} />
          </div>
          <div className="space-y-3">
            <div className="text-[11px] uppercase tracking-wide text-slate-400">Category</div>
            <ShareRow label="Residential" count={by_category.residential || 0} total={total_listings} />
            <ShareRow label="Commercial" count={by_category.commercial || 0} total={total_listings} />
          </div>
        </Card>

        <Card id="top-cities" title="Top cities" subtitle="By active listings" action={<ViewAll href="/admin/cities" />} bodyClass="px-5 pb-5 space-y-3">
          {by_city.length
            ? by_city.map((c) => <ShareRow key={c.name} label={c.name} count={c.count} max={cityMax} />)
            : <Empty icon="map" text="No city data yet" />}
        </Card>
      </div>

      {/* Export */}
      <Card id="export" title="Export & backup" subtitle="Download your data as spreadsheets, or everything as one archive" bodyClass="px-5 pb-5">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {['properties', 'societies', 'areas'].map((key) => (
            <div key={key} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2.5">
              <span className="flex-1 text-sm text-slate-700 capitalize">{key}</span>
              <a href={`${API}/admin/export/${key}?fmt=xlsx`} className="text-xs rounded-md border border-slate-200 px-2 py-1 text-slate-600 hover:border-slate-300 hover:text-slate-900">XLSX</a>
              <a href={`${API}/admin/export/${key}?fmt=csv`} className="text-xs rounded-md border border-slate-200 px-2 py-1 text-slate-600 hover:border-slate-300 hover:text-slate-900">CSV</a>
            </div>
          ))}
          <a href={`${API}/admin/export-backup`} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2.5 text-sm">
            <AdminIcon name="download" className="w-4 h-4" /> Full backup (.zip)
          </a>
        </div>
      </Card>
    </div>
  );
}
