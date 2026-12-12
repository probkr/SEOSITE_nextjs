import Link from 'next/link';
import Image from 'next/image';
import { getCities, getProperties, getAreas, getTopSocieties, getTopAreas } from '@/lib/api';
import { SITE_URL } from '@/lib/config';
import PropertyCard from '@/components/PropertyCard';
import JsonLd from '@/components/JsonLd';
import HomeSearchWidget from '@/components/HomeSearchWidget';
import HeroPointsTicker from '@/components/HeroPointsTicker';
import CountUp from '@/components/CountUp';
import { CITY_LANDMARKS } from '@/lib/cityLandmarks';
import { organizationSchema, websiteSchema } from '@/lib/schema';

export const revalidate = 300;

export async function generateMetadata() {
  return {
    title: 'AllFlats | Buy, Sell & Rent Properties in Ahmedabad & Gandhinagar',
    description: 'Search verified residential and commercial properties for sale and rent in Ahmedabad and Gandhinagar. Post your property free on AllFlats.',
    alternates: { canonical: `${SITE_URL}/` },
    openGraph: {
      title: 'AllFlats | Real Estate in Ahmedabad & Gandhinagar',
      description: 'Search verified residential and commercial properties for sale and rent.',
      url: `${SITE_URL}/`,
    },
  };
}

const HERO_POINTS = (total) => [
  total ? `${total.toLocaleString('en-IN')}+ Verified Properties` : 'Verified Properties',
  'Free to List',
  'Owners & Trusted Brokers',
];

// Heroicons (outline) paths: check badge, rupee, bolt, map pin.
const TRUST_BADGES = [
  { label: 'Verified Listings', sub: 'Every property checked', icon: ['M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.746 3.746 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z'] },
  { label: 'Free to List', sub: 'No listing fees', icon: ['M15 8.25H9m6 3H9m3 6-3-3h1.5a3 3 0 1 0 0-6M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'] },
  { label: 'Quick Responses', sub: 'Hear back fast', icon: ['m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z'] },
  { label: 'Ahmedabad & Gandhinagar', sub: 'Local expertise', icon: ['M15 10.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z', 'M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1 1 15 0Z'] },
];

const unsplash = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=600&h=450&q=70`;

const PROPERTY_TYPES = [
  { label: 'Flats', sub: '1–4 BHK apartments', slug: 'flats', trans: 'sale', group: 'res', img: unsplash('1545324418-cc1a3fa10c00') },
  { label: 'Bungalows', sub: 'Independent homes', slug: 'bungalows', trans: 'sale', group: 'res', img: unsplash('1570129477492-45c003edd2be') },
  { label: 'Tenements', sub: 'Row houses', slug: 'tenements', trans: 'sale', group: 'res', img: unsplash('1628624747186-a941c476b7ef') },
  { label: 'Villas', sub: 'Premium gated homes', slug: 'villas', trans: 'sale', group: 'res', img: unsplash('1613490493576-7fde63acd811') },
  { label: 'Plots', sub: 'Residential land', slug: 'plots', trans: 'sale', group: 'res', img: unsplash('1500382017468-9049fed747ef') },
  { label: 'Offices', sub: 'Workspaces & IT parks', slug: 'offices', trans: 'sale', group: 'com', img: unsplash('1497366216548-37526070297c') },
  { label: 'Shops', sub: 'Retail & showrooms', slug: 'shops', trans: 'sale', group: 'com', img: unsplash('1441986300917-64674bd600d8') },
  { label: 'Warehouses', sub: 'Storage & godowns', slug: 'warehouses', trans: 'sale', group: 'com', img: unsplash('1553413077-190dd305871c') },
];

// Residential = brand purple, commercial = amber, so the two groups are distinguishable at a glance.
const GROUP_CHIP = {
  res: { label: 'Residential', cls: 'bg-primary text-white' },
  com: { label: 'Commercial', cls: 'bg-accent text-gray-900' },
};

const WHY_FEATURES = [
  {
    title: 'Verified Listings',
    text: 'Every property is checked for authenticity before it goes live.',
    icon: <><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4" /></>,
  },
  {
    title: 'Local City Experts',
    text: 'Deep local knowledge across Ahmedabad & Gandhinagar.',
    icon: <><path d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z" /><circle cx="12" cy="11" r="3" /></>,
  },
  {
    title: 'Fast Response',
    text: 'Get connected to interested buyers and tenants quickly.',
    icon: <path d="M13 3L4 14h7l-1 7 9-11h-7z" />,
  },
  {
    title: 'Trusted by Thousands',
    text: 'Buyers, tenants, and owners across the city trust AllFlats.',
    icon: <><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0112 0" /><path d="M16 5.5a3 3 0 010 5M18 14a5 5 0 013 6" /></>,
  },
];

// Same testimonials as the live prbroker.in homepage.
const TESTIMONIALS = [
  { quote: 'Found our dream 3BHK within two weeks. The listings were genuine and the owner was easy to reach, no broker hassle at all.', name: 'Priya Shah', initials: 'PS', role: 'Homebuyer, Bopal' },
  { quote: 'Listed my flat for free and got serious inquiries within days. AllFlats made renting out my property effortless.', name: 'Ketan Patel', initials: 'KP', role: 'Property Owner, Gandhinagar' },
  { quote: 'Searching for a rental used to be so tedious. The verified listings saved us so much time and stress.', name: 'Ravi & Neha Joshi', initials: 'RJ', role: 'Tenants, Chandkheda' },
  { quote: 'Transparent pricing and real photos, exactly what we needed while comparing properties online.', name: 'Anjali Mehta', initials: 'AM', role: 'Homebuyer, Gandhinagar' },
];

const POST_STEPS = [
  { title: 'Post for Free', text: 'Add your property details in minutes' },
  { title: 'Get Verified', text: 'Our team reviews and approves your listing' },
  { title: 'Receive Inquiries', text: 'Connect directly with interested buyers & tenants' },
];


// The two "Latest" rows on the homepage: newest listings with photos, split by transaction.
const LATEST_SECTIONS = [
  {
    key: 'buy',
    eyebrow: 'For Sale',
    title: 'Latest Properties for Sale',
    sub: 'Freshly listed homes, plots and offices to buy',
    href: '/ahmedabad/residential-property-for-sale/',
    dot: 'bg-primary',
    eyebrowCls: 'bg-primary-50 text-primary',
  },
  {
    key: 'rent',
    eyebrow: 'For Rent',
    title: 'Latest Properties for Rent',
    sub: 'New rentals for families, bachelors and businesses',
    href: '/ahmedabad/residential-property-for-rent/',
    dot: 'bg-emerald-600',
    eyebrowCls: 'bg-emerald-50 text-emerald-700',
  },
];

function LatestSection({ s, properties }) {
  return (
    <div>
      <div className="flex items-end justify-between gap-4 mb-5">
        <div className="min-w-0">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${s.eyebrowCls}`}>
            <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
            {s.eyebrow}
          </span>
          <h2 className="mt-2 text-2xl md:text-3xl font-bold font-heading text-gray-900">{s.title}</h2>
          <p className="mt-1 text-sm text-gray-500">{s.sub}</p>
        </div>
        <Link
          href={s.href}
          className="shrink-0 inline-flex items-center gap-1 px-4 py-2 rounded-full border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:border-primary hover:text-primary transition-colors"
        >
          View all
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
        </Link>
      </div>
      {properties.length === 0 ? (
        <p className="text-gray-500">No properties available right now. Please check back soon.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {properties.map((p) => (
            <PropertyCard key={p.propertyId || p.slug} p={p} />
          ))}
        </div>
      )}
    </div>
  );
}

// Towers drawn in the hero's bottom-right corner (800x300 SVG box).
const HERO_TOWERS = [
  { x: 548, top: 176, w: 62, rows: 4 },
  { x: 622, top: 112, w: 74, rows: 6 },
  { x: 708, top: 150, w: 60, rows: 5 },
];

export default async function HomePage() {
  const latestQuery = (transactionType) =>
    getProperties({ status: 'active', isApproved: true, hasPhotos: true, transactionType, limit: 4, sort: '-createdAt' }, { revalidate: 300 });
  const [cities, latestSale, latestRent, totalStats, allAreas, topSocietiesRaw, topAreasRaw] = await Promise.all([
    getCities({ revalidate: 3600 }),
    latestQuery('buy'),
    latestQuery('rent'),
    getProperties({ status: 'active', isApproved: true, limit: 1 }, { revalidate: 300 }),
    getAreas({}, { revalidate: 3600 }),
    getTopSocieties({ limit: 8 }, { revalidate: 3600 }).catch(() => []),
    getTopAreas({ limit: 10 }, { revalidate: 3600 }).catch(() => []),
  ]);
  const topSocieties = Array.isArray(topSocietiesRaw) ? topSocietiesRaw : [];
  // The localities with the most listings in each city: the search box lists them before
  // anything is typed ("Popular searches in Ahmedabad").
  const popularByCity = Object.fromEntries(await Promise.all(
    (cities || []).map(async (c) => {
      const list = await getTopAreas({ cityId: c.id || c._id, limit: 8 }, { revalidate: 3600 }).catch(() => []);
      return [c.slug, (Array.isArray(list) ? list : []).map((a) => ({ name: a.name, slug: a.slug, count: a.propertyCount || 0 }))];
    })
  ));
  const topAreas = Array.isArray(topAreasRaw) ? topAreasRaw : [];
  const latestByTrans = { buy: latestSale?.data || [], rent: latestRent?.data || [] };
  const totalListings = totalStats?.total || 0;
  const cityNames = (cities || []).map((c) => c.name);
  const whyStats = [
    { to: totalListings || 2000, suffix: '+', label: 'Verified Listings' },
    { to: 0, prefix: '₹', label: 'To list your property' },
    { to: cityNames.length || 2, label: cityNames.length ? cityNames.join(' · ') : 'Ahmedabad · Gandhinagar' },
  ];
  const maxSocietyCount = Math.max(1, ...topSocieties.map((s) => s.propertyCount || 0));

  const orgLd = organizationSchema();
  const websiteLd = websiteSchema();

  return (
    <div>
      <JsonLd data={orgLd} />
      <JsonLd data={websiteLd} />

      {/* Hero */}
      {/* -mt-16 pulls the hero under the sticky h-16 header so its blur shows over the backdrop.
          No overflow-hidden on the section: the search widget's locality dropdown must hang below
          the hero, so only the decorative layer below is clipped. All tints come from brand-color.js. */}
      <section className="relative -mt-16 pt-16">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-b-[2rem] md:rounded-b-[3rem] bg-gradient-to-b from-primary-50 via-primary-50 to-white">
          {/* AllFlats banner look: soft peach waves in the top-left corner. */}
          <svg className="absolute top-0 left-0 w-64 sm:w-96 md:w-[34rem] h-auto" viewBox="0 0 600 400" fill="none">
            <path className="fill-primary-100" d="M0 0H430C340 40 240 120 160 210C105 270 55 305 0 325Z" />
            <path className="fill-primary-200/50" d="M0 0H270C205 50 135 120 85 172C52 205 26 222 0 232Z" />
            <path className="stroke-primary-200" strokeWidth="2" d="M0 372C125 305 225 172 325 92C385 42 445 12 530 0" />
          </svg>
          {/* Bottom-right: light towers with windows, half hidden behind a rising wave. */}
          <svg className="absolute bottom-0 right-0 hidden md:block w-[34rem] lg:w-[42rem] h-auto" viewBox="0 0 800 300" fill="none">
            <path className="fill-primary-100/70" d="M0 300C150 232 320 202 480 210C620 218 720 180 800 118V300Z" />
            {HERO_TOWERS.map((t) => (
              <g key={t.x}>
                <path className="fill-primary-100 stroke-primary-200/80" strokeWidth="1.5" strokeLinejoin="round" d={`M${t.x} 300V${t.top}L${t.x + t.w / 2} ${t.top - 18}L${t.x + t.w} ${t.top}V300Z`} />
                {Array.from({ length: t.rows }, (_, r) => [0, 1].map((c) => (
                  <rect key={`${r}-${c}`} className="fill-primary-200/60" x={t.x + 12 + c * (t.w / 2 - 6)} y={t.top + 16 + r * 26} width="12" height="14" rx="1.5" />
                )))}
              </g>
            ))}
            <path className="fill-primary-50" d="M0 300C200 262 380 250 540 262C660 272 742 250 800 222V300Z" />
          </svg>
          {/* One soft glow so the cream doesn't look flat. */}
          <div className="absolute -top-24 right-0 h-72 w-72 md:h-96 md:w-96 rounded-full bg-accent/15 blur-3xl motion-safe:animate-blob" />
        </div>
        {/* Phones get a compact heading and the points one at a time, so the search box fits on the first screen. */}
        <div className="container-px relative pt-6 pb-10 md:pt-20 md:pb-12 text-center">

          <h1 className="text-[28px] sm:text-4xl md:text-6xl font-extrabold font-heading text-gray-900 tracking-tight leading-[1.1] md:leading-[1.05]">
            Find your next home,<br className="hidden md:block" />{' '}
            <span className="bg-gradient-to-r from-primary-400 via-primary to-primary-600 bg-clip-text text-transparent">faster than you&apos;d think.</span>
          </h1>
          <HeroPointsTicker points={HERO_POINTS(totalListings)} className="mt-3 md:hidden" />
          <ul className="hidden md:flex mt-5 flex-wrap justify-center items-center gap-x-3 gap-y-1 text-gray-600 text-lg font-medium">
            {HERO_POINTS(totalListings).map((pt, i) => (
              <li key={pt} className="flex items-center gap-3">
                {i > 0 && <span aria-hidden="true" className="text-accent">&bull;</span>}
                {pt}
              </li>
            ))}
          </ul>

          <div className="mt-5 md:mt-10">
            <HomeSearchWidget cities={cities} areas={allAreas || []} popularAreas={popularByCity} />
          </div>

          </div>
      </section>

      {/* Trust badges */}
      {/* One card split into cells by 1px gaps over a gray backing, so the dividers stay
          right in both the 2-column (mobile) and 4-column layouts. */}
      <section className="bg-white">
        <div className="container-px py-6 md:pt-6 md:pb-8">
          <ul className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-2xl border border-gray-100 bg-gray-100 shadow-card">
            {TRUST_BADGES.map((b) => (
              // Icon above the text on phones (half-width cells are too narrow for side by side).
              <li key={b.label} className="group flex flex-col items-start gap-3 sm:flex-row sm:items-center md:gap-4 bg-white p-4 md:p-5 transition-colors hover:bg-primary-50/50">
                <span className="flex h-10 w-10 sm:h-11 sm:w-11 md:h-12 md:w-12 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary ring-1 ring-primary-100 transition-colors group-hover:bg-primary group-hover:text-white group-hover:ring-primary">
                  <svg className="h-5 w-5 md:h-6 md:w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
                    {b.icon.map((d) => <path key={d} d={d} />)}
                  </svg>
                </span>
                <div className="min-w-0">
                  <div className="font-heading text-sm md:text-[15px] font-bold leading-snug text-gray-900">{b.label}</div>
                  <div className="mt-0.5 text-xs md:text-sm text-gray-500">{b.sub}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Browse by property type */}
      <section className="container-px section-py">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold font-heading text-gray-900">Browse by Property Type</h2>
            <p className="mt-1 text-sm text-gray-500">Homes, land and commercial spaces across Ahmedabad</p>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-xs font-semibold text-gray-500">
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-primary" />Residential</span>
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-accent" />Commercial</span>
          </div>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 md:gap-3">
          {PROPERTY_TYPES.map((t) => {
            const chip = GROUP_CHIP[t.group];
            return (
              <Link
                key={t.slug}
                href={`/ahmedabad/${t.slug}-for-${t.trans}/`}
                className="group relative block aspect-[4/5] overflow-hidden rounded-xl bg-gray-200 shadow-card hover:shadow-float transition-shadow duration-300"
              >
                <Image
                  src={t.img}
                  alt={`${t.label} for sale in Ahmedabad`}
                  fill
                  sizes="(min-width: 1024px) 13vw, (min-width: 640px) 25vw, 33vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <span className={`absolute top-2 left-2 text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${chip.cls}`}>
                  {chip.label}
                </span>
                <div className="absolute inset-x-0 bottom-0 p-2.5 flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold font-heading text-white text-sm leading-tight">{t.label}</div>
                    <div className="mt-0.5 text-[11px] text-gray-200 truncate hidden sm:block">{t.sub}</div>
                  </div>
                  <span className="hidden w-8 h-8 shrink-0 rounded-full bg-white/20 backdrop-blur text-white items-center justify-center transition-colors group-hover:bg-white group-hover:text-gray-900">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Explore by city */}
      <section className="container-px section-py">
        <div className="mb-6">
          <h2 className="text-2xl md:text-3xl font-bold font-heading text-gray-900">Explore by City</h2>
          <p className="mt-1 text-sm text-gray-500">Pick a city to see homes for sale and rent</p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
          {(cities || []).map((c) => {
            const lm = CITY_LANDMARKS[c.slug];
            return (
              <div key={c.slug} className="group bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-card hover:shadow-float transition-shadow duration-300">
                <div className="relative aspect-[16/9] overflow-hidden bg-gradient-to-br from-primary-100 to-primary-50">
                  {lm ? (
                    <Image
                      src={lm.img}
                      alt={`${lm.place}, ${c.name}`}
                      fill
                      sizes="(min-width: 1024px) 25vw, 50vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-6xl font-extrabold font-heading text-primary/20">
                      {c.name?.charAt(0)}
                    </span>
                  )}
                  <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                  <Link href={`/${c.slug}`} aria-label={`Properties in ${c.name}`} className="absolute inset-0" />
                  {lm && (
                    <span className="pointer-events-none absolute left-2.5 bottom-2 right-2.5 flex items-center gap-1 min-w-0 text-[11px] font-semibold text-white">
                      <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                      <span className="truncate">{lm.place}</span>
                    </span>
                  )}
                  {lm?.credit && (
                    <a
                      href={lm.credit.href}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      title={`Photo: ${lm.credit.by} / ${lm.credit.license}`}
                      className="absolute right-1.5 top-1.5 max-w-[calc(100%-0.75rem)] truncate rounded bg-black/30 px-1 text-[9px] leading-4 text-white/85 hover:text-white"
                    >
                      Photo: {lm.credit.by} / {lm.credit.license}
                    </a>
                  )}
                </div>
                {/* Phones (two narrow cards per row): name on top, Buy / Rent as two equal buttons
                    below. sm and up: name on the left, Buy | Rent on the right. */}
                <div className="px-3 py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <h3 className="font-bold text-base font-heading text-gray-900 leading-tight truncate">
                      <Link href={`/${c.slug}`} className="hover:text-primary transition-colors">{c.name}</Link>
                    </h3>
                    <div className="text-xs text-gray-500 truncate">{c.state}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:flex sm:items-center sm:gap-1 text-sm font-semibold shrink-0">
                    <Link href={`/${c.slug}/residential-property-for-sale/`} className="text-center px-2 py-1.5 sm:py-1 rounded-md border border-gray-200 sm:border-0 text-gray-700 hover:bg-primary-50 hover:text-primary transition-colors">Buy</Link>
                    <span aria-hidden="true" className="hidden sm:inline text-gray-300">|</span>
                    <Link href={`/${c.slug}/residential-property-for-rent/`} className="text-center px-2 py-1.5 sm:py-1 rounded-md border border-gray-200 sm:border-0 text-gray-700 hover:bg-primary-50 hover:text-primary transition-colors">Rent</Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Latest properties */}
      <section className="container-px section-py space-y-14">
        {LATEST_SECTIONS.map((s) => (
          <LatestSection key={s.key} s={s} properties={latestByTrans[s.key]} />
        ))}
      </section>

      {/* Why AllFlats */}
      {/* Dark navy panel (logo navy, primary-900) so this band stands apart from the white
          card rows around it. Glows drift slowly; cards and stats rise in on scroll (.reveal). */}
      <section className="container-px section-py">
        <div className="relative isolate overflow-clip rounded-2xl sm:rounded-3xl bg-primary-900 px-4 py-6 sm:px-7 sm:py-7 md:px-9 md:py-9">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
            <div className="absolute inset-0 bg-dot-grid [mask-image:radial-gradient(ellipse_at_top_left,black_20%,transparent_70%)]" />
            <div className="absolute -top-24 -left-20 h-64 w-64 rounded-full bg-primary/30 blur-3xl motion-safe:animate-blob" />
            <div className="absolute -bottom-32 right-0 h-72 w-72 rounded-full bg-accent/20 blur-3xl motion-safe:animate-blob [animation-delay:-7s]" />
          </div>

          <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 lg:gap-10 items-center">
            <div className="reveal">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary-200">
                <span aria-hidden="true" className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-primary-300 opacity-75 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-primary-300" />
                </span>
                Why AllFlats
              </span>
              <h2 className="mt-3 text-2xl md:text-3xl font-extrabold font-heading !text-white tracking-tight leading-[1.1]">
                Why choose{' '}
                <span className="bg-gradient-to-r from-primary-300 via-primary-400 to-accent bg-clip-text text-transparent">AllFlats</span>
              </h2>
              <p className="mt-2 max-w-md text-sm md:text-[15px] text-gray-300 leading-relaxed">
                Everything you need for a hassle-free property search, from first look to final handshake.
              </p>

              <dl className="mt-5 grid grid-cols-3 gap-2">
                {whyStats.map((s, i) => (
                  <div
                    key={s.label}
                    style={{ '--reveal-i': i + 1 }}
                    className="reveal min-w-0 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 backdrop-blur-sm"
                  >
                    <dt className="sr-only">{s.label}</dt>
                    <dd className="text-lg md:text-xl font-extrabold font-heading text-white">
                      <CountUp to={s.to} prefix={s.prefix} suffix={s.suffix} />
                    </dd>
                    <dd className="mt-0.5 text-[10px] md:text-[11px] text-gray-400 leading-snug">{s.label}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* Phones: compact rows (icon beside the text, no number). sm and up: 2x2 cards. */}
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
              {WHY_FEATURES.map((f, i) => (
                <li key={f.title} className="reveal" style={{ '--reveal-i': i }}>
                  <div className="group relative flex h-full items-start gap-3 overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] p-3 sm:block sm:p-4 transition-all duration-300 hover:-translate-y-1 hover:border-primary/40 hover:bg-white/[0.07] hover:shadow-[0_20px_50px_-15px_rgba(234,106,31,0.35)]">
                    {/* Light sweep across the card on hover. */}
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0 transition-all duration-700 group-hover:left-[120%] group-hover:opacity-100" />
                    <div className="flex shrink-0 items-start justify-between">
                      <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg bg-gradient-to-br from-primary-400 to-primary-600 text-white shadow-lg shadow-primary/30 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6">
                        <svg className="h-4 w-4 sm:h-[18px] sm:w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">{f.icon}</svg>
                      </div>
                      <span aria-hidden="true" className="hidden sm:inline font-heading text-xl font-extrabold text-white/[0.07] transition-colors duration-300 group-hover:text-primary/30">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="sm:mt-3 text-sm sm:text-[15px] font-bold font-heading !text-white leading-tight">{f.title}</h3>
                      <p className="mt-0.5 sm:mt-1 text-xs sm:text-[13px] text-gray-400 leading-snug">{f.text}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Societies */}
      {/* Slim ranked rows: rank, name + area, listing count; a thin bar on the bottom edge
          shows each society's listings against the #1. */}
      <section className="container-px pt-12 md:pt-16 pb-5 md:pb-6">
        <div className="reveal flex items-end justify-between gap-4 mb-5">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
              <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" /></svg>
              Most Popular
            </span>
            <h2 className="mt-2 text-2xl md:text-3xl font-extrabold font-heading text-gray-900 tracking-tight leading-tight">
              Top <span className="bg-gradient-to-r from-primary-400 via-primary to-primary-600 bg-clip-text text-transparent">Societies</span>
            </h2>
            <p className="mt-1 text-sm text-gray-500">Popular societies with the most active listings</p>
          </div>
          <Link
            href="/societies/"
            className="group shrink-0 inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-gray-800 transition-all hover:border-primary hover:bg-primary hover:text-white hover:shadow-lg hover:shadow-primary/25"
          >
            View all
            <svg className="h-4 w-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
          </Link>
        </div>

        {topSocieties.length > 0 && (
          // Phones show the top 5 in compact rows ("View all" has the rest); sm and up show all 8.
          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            {topSocieties.map((s, i) => (
              <li key={s.id} className={`reveal ${i >= 5 ? 'hidden sm:block' : ''}`} style={{ '--reveal-i': i % 4 }}>
                <Link
                  href={s.citySlug && s.areaSlug ? `/${s.citySlug}/${s.areaSlug}/${s.slug}` : '/societies/'}
                  className="group relative flex items-center gap-3 overflow-clip rounded-xl border border-gray-100 bg-white px-3 py-3 sm:px-4 sm:py-5 shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[0_14px_30px_-14px_rgba(234,106,31,0.45)]"
                >
                  <span
                    aria-label={`Rank ${i + 1}`}
                    className={`flex h-9 w-9 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-lg sm:rounded-xl font-heading text-sm sm:text-base font-extrabold tabular-nums transition-all duration-300 group-hover:scale-105 ${
                      i < 3
                        ? 'bg-gradient-to-br from-primary-400 to-primary-600 text-white shadow-md shadow-primary/25'
                        : 'bg-primary-50 text-primary group-hover:bg-primary group-hover:text-white'
                    }`}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>

                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[15px] sm:text-base font-bold font-heading leading-tight text-gray-900 transition-colors group-hover:text-primary">{s.name}</h3>
                    <p className="mt-0.5 sm:mt-1 flex items-center gap-1 text-xs sm:text-[13px] text-gray-500">
                      <svg className="h-3 w-3 shrink-0 text-gray-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                      <span className="truncate">{[s.areaName, s.cityName].filter(Boolean).join(', ')}</span>
                    </p>
                  </div>

                  <div className="shrink-0 text-right">
                    <div className="font-heading text-base sm:text-lg font-extrabold leading-none text-gray-900 tabular-nums">{s.propertyCount}</div>
                    <div className="mt-1 text-[9px] sm:text-[10px] font-medium uppercase tracking-wide text-gray-400">listings</div>
                  </div>

                  {/* Popularity against the #1 society. */}
                  <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px] bg-gray-100">
                    <span
                      className="reveal-bar block h-full bg-gradient-to-r from-primary-400 to-accent"
                      style={{ width: `${Math.max(8, Math.round(((s.propertyCount || 0) / maxSocietyCount) * 100))}%` }}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Top areas */}
      {/* Sits right under Top Societies (small top padding) as a row of locality chips. */}
      {topAreas.length > 0 && (
        <section className="container-px pt-5 md:pt-6 pb-12 md:pb-16">
          <div className="reveal flex items-end justify-between gap-4 mb-5">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
                <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M3 17l6-6 4 4 8-8M15 7h6v6" /></svg>
                Trending Localities
              </span>
              <h2 className="mt-2 text-2xl md:text-3xl font-extrabold font-heading text-gray-900 tracking-tight leading-tight">
                Top <span className="bg-gradient-to-r from-primary-400 via-primary to-primary-600 bg-clip-text text-transparent">Areas</span>
              </h2>
              <p className="mt-1 text-sm text-gray-500">Localities with the most properties available right now</p>
            </div>
          </div>

          <ul className="flex flex-wrap gap-2.5">
            {topAreas.map((a, i) => (
              <li key={a.id} className="reveal" style={{ '--reveal-i': i % 5 }}>
                <Link
                  href={`/${a.citySlug || 'ahmedabad'}/${a.slug}`}
                  className="group inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white py-1.5 pl-1.5 pr-4 text-sm shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary hover:bg-primary hover:shadow-lg hover:shadow-primary/25"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary-50 text-primary transition-colors duration-300 group-hover:bg-white/20 group-hover:text-white">
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a2 2 0 01-2.828 0l-4.243-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                  </span>
                  <span className="font-semibold text-gray-800 transition-colors group-hover:text-white">{a.name}</span>
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-bold tabular-nums text-gray-600 transition-colors group-hover:bg-white/20 group-hover:text-white">
                    {(a.propertyCount || 0).toLocaleString('en-IN')}
                  </span>
                  <svg className="-ml-1 h-3.5 w-0 opacity-0 transition-all duration-300 group-hover:ml-0 group-hover:w-3.5 group-hover:opacity-100 text-white" fill="none" stroke="currentColor" strokeWidth="2.4" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Testimonials */}
      <section className="container-px section-py">
        <h2 className="text-2xl md:text-3xl font-bold font-heading text-gray-900">What Our Customers Say</h2>
        <p className="mt-1 text-gray-500">Hear from buyers, tenants, and owners who found what they were looking for</p>
        <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {TESTIMONIALS.map((t) => (
            <figure key={t.name} className="flex flex-col p-6 bg-white rounded-2xl border border-gray-100 shadow-card">
              <div className="flex gap-0.5 text-accent" aria-label="5 out of 5 stars">
                {[0, 1, 2, 3, 4].map((n) => (
                  <svg key={n} className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true"><path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.07 3.29a1 1 0 00.95.69h3.46c.97 0 1.37 1.24.59 1.81l-2.8 2.03a1 1 0 00-.36 1.12l1.07 3.29c.3.92-.76 1.69-1.54 1.12l-2.8-2.03a1 1 0 00-1.18 0l-2.8 2.03c-.78.57-1.84-.2-1.54-1.12l1.07-3.29a1 1 0 00-.36-1.12L2.98 8.72c-.78-.57-.38-1.81.59-1.81h3.46a1 1 0 00.95-.69l1.07-3.29z" /></svg>
                ))}
              </div>
              <blockquote className="mt-4 flex-1 text-[15px] text-gray-700 leading-relaxed">&ldquo;{t.quote}&rdquo;</blockquote>
              <figcaption className="mt-5 flex items-center gap-3">
                <span className="w-11 h-11 shrink-0 rounded-full bg-primary-50 text-primary font-bold text-sm flex items-center justify-center">
                  {t.initials}
                </span>
                <span className="min-w-0">
                  <span className="block font-bold text-gray-900 leading-tight">{t.name}</span>
                  <span className="block mt-0.5 text-sm text-gray-500">{t.role}</span>
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* CTA banner */}
      <section className="bg-gradient-to-br from-primary-600 to-primary-800">
        <div className="container-px py-14 md:py-16 text-center">
          <h2 className="text-2xl md:text-3xl font-bold font-heading text-white">Have a Property to Sell or Rent?</h2>
          <p className="text-primary-100 mt-2">List it on AllFlats for free and reach thousands of verified buyers and tenants.</p>

          <ol className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 md:gap-5 max-w-3xl mx-auto">
            {POST_STEPS.map((step, i) => (
              <li key={step.title} className="rounded-2xl bg-white/10 border border-white/10 backdrop-blur-sm px-5 py-6">
                <span className="mx-auto w-10 h-10 rounded-full bg-white/20 text-white font-bold flex items-center justify-center">{i + 1}</span>
                <h3 className="mt-4 font-bold text-white">{step.title}</h3>
                <p className="mt-1.5 text-sm text-primary-100 leading-snug">{step.text}</p>
              </li>
            ))}
          </ol>

          <Link href="/post-property/" className="btn-accent inline-flex mt-10 !px-7">Post Property FREE</Link>
        </div>
      </section>
    </div>
  );
}
