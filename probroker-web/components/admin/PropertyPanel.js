'use client';

import { useState } from 'react';
import AdminIcon from './AdminIcon';
import StatusPill from './StatusPill';
import { listingTitle, listingPrice, timeAgo } from './dashboardFormat';
import { formatDate } from '@/lib/format';

// Right-side property card for /admin/listings. Docked beside the sheet on xl screens, a slide-over
// on smaller ones. Shows the row's data straight away (the list API returns full documents);
// "Edit" opens the full editor (PropertyEditDrawer).

const cap = (s = '') => String(s).charAt(0).toUpperCase() + String(s).slice(1);
const nf = (n) => Number(n || 0).toLocaleString('en-IN');
const STATUS_CHOICES = ['active', 'pending', 'sold', 'rented'];

function photosOf(p) {
  if (Array.isArray(p.images) && p.images.length) {
    return [...p.images].sort((a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0) || (a.order_index ?? 0) - (b.order_index ?? 0))
      .map((i) => i.url).filter(Boolean);
  }
  return (p.photos || []).filter(Boolean);
}

function floorText(p) {
  if (p.floorNumber === null || p.floorNumber === undefined) return '';
  const f = p.floorNumber === 0 ? 'Ground' : p.floorNumber === -1 ? 'Basement' : `${p.floorNumber}`;
  return p.totalFloors ? `${f} of ${p.totalFloors}` : f;
}

function Fact({ label, value }) {
  if (value === '' || value === null || value === undefined) return null;
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2 min-w-0">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="text-[13px] font-medium text-slate-900 truncate" title={String(value)}>{value}</div>
    </div>
  );
}

function Section({ title, children, aside }) {
  return (
    <section className="px-5 py-4 border-t border-slate-100">
      <div className="flex items-center justify-between mb-2.5">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{title}</h4>
        {aside}
      </div>
      {children}
    </section>
  );
}

// review: owner submission awaiting approval (no status / verify / delete; Activity shows the wait).
// footer: replaces the default View live / Edit bar. notice: shown under the price (e.g. duplicate warning).
export default function PropertyPanel({ property: p, index, total, onClose, onPrev, onNext, actions = {}, review = false, footer = null, notice = null }) {
  const photos = photosOf(p);
  const [photo, setPhoto] = useState(0);
  const [moreText, setMoreText] = useState(false);
  const [copied, setCopied] = useState(false);
  const phone = String(p.contactPhone || '').replace(/\D/g, '').slice(-10);
  const description = p.description || p.aiDescription || '';
  const place = [p.premiseName, p.areaName, p.cityName].filter(Boolean).join(', ');
  const issues = [...(p.dataIssues || []), ...(p.missingFields || []).map((f) => `Missing: ${f}`)];

  function copyId() {
    navigator.clipboard?.writeText(p.propertyId).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200); });
  }

  return (
    <>
      <div className="fixed inset-0 z-[55] bg-slate-900/30 xl:hidden" onClick={onClose} />
      <aside
        aria-label={`Property ${p.propertyId}`}
        className="fixed inset-y-0 right-0 z-[60] w-full max-w-md bg-white shadow-2xl flex flex-col animate-fade-in
                   xl:inset-auto xl:z-auto xl:sticky xl:top-20 xl:w-[360px] 2xl:w-[400px] xl:max-w-none xl:shrink-0 xl:h-[calc(100vh-7rem)] xl:rounded-xl xl:border xl:border-slate-200 xl:shadow-none overflow-hidden"
      >
        {/* Header: position, prev / next, close */}
        <header className="flex items-center gap-2 px-4 h-12 border-b border-slate-200 shrink-0">
          <button type="button" onClick={copyId} title="Copy property ID"
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-1 font-mono text-[12px] text-slate-600 hover:bg-slate-200">
            {p.propertyId}
            <span className="font-sans text-[11px] text-slate-400">{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <span className="text-[12px] text-slate-400 tabular-nums">{nf(index)} / {nf(total)}</span>
          <div className="ml-auto flex items-center gap-0.5">
            <button type="button" onClick={onPrev || undefined} disabled={!onPrev} aria-label="Previous property (↑)" title="Previous (↑)"
              className="grid place-items-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent">
              <AdminIcon name="chevronDown" className="w-4 h-4 rotate-180" />
            </button>
            <button type="button" onClick={onNext || undefined} disabled={!onNext} aria-label="Next property (↓)" title="Next (↓)"
              className="grid place-items-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent">
              <AdminIcon name="chevronDown" className="w-4 h-4" />
            </button>
            <button type="button" onClick={onClose} aria-label="Close (Esc)" title="Close (Esc)"
              className="grid place-items-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100">
              <AdminIcon name="close" className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          {/* Photos */}
          <div className="p-4 pb-0">
            <div className="relative aspect-[16/9] rounded-lg overflow-hidden bg-slate-100">
              {photos.length ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photos[photo]} alt="" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full grid place-items-center text-slate-400">
                  <div className="text-center">
                    <AdminIcon name={p.category === 'commercial' ? 'office' : 'home'} className="w-8 h-8 mx-auto mb-1" />
                    <div className="text-xs">No photos</div>
                  </div>
                </div>
              )}
              {photos.length > 1 && (
                <span className="absolute bottom-2 right-2 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[11px] text-white tabular-nums">{photo + 1} / {photos.length}</span>
              )}
            </div>
            {photos.length > 1 && (
              <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
                {photos.slice(0, 12).map((src, i) => (
                  <button key={src + i} type="button" onClick={() => setPhoto(i)}
                    className={`shrink-0 w-14 h-10 rounded-md overflow-hidden ring-2 ${i === photo ? 'ring-teal-600' : 'ring-transparent opacity-70 hover:opacity-100'}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Title, price, tags */}
          <div className="px-5 pt-3 pb-4">
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              <StatusPill status={p.status} />
              <span className="inline-flex rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{p.transactionType === 'rent' ? 'For rent' : 'For sale'}</span>
              <span className="inline-flex rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">{cap(p.category || 'residential')}</span>
              {p.isVerified && <span className="inline-flex items-center gap-0.5 rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-700"><AdminIcon name="check" className="w-3 h-3" strokeWidth={2.5} />Verified</span>}
            </div>
            <h2 className="text-[17px] font-semibold text-slate-900 leading-snug">{listingTitle(p)}</h2>
            {place && <p className="mt-1 flex items-start gap-1 text-[13px] text-slate-500"><AdminIcon name="pin" className="w-4 h-4 shrink-0 mt-px" />{place}</p>}
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-slate-900 tabular-nums">{listingPrice(p)}</span>
              {p.sqft > 0 && p.price > 0 && p.transactionType !== 'rent' && (
                <span className="text-[12px] text-slate-500">₹{nf(Math.round(p.price / p.sqft))}/ft²</span>
              )}
            </div>
          </div>

          {notice && <div className="px-5 pb-4">{notice}</div>}

          {/* Status (live properties only) */}
          {!review && <Section title="Status">
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
              {STATUS_CHOICES.map((s) => (
                <button key={s} type="button" onClick={() => actions.setStatus(p, s)}
                  className={`rounded-md py-1.5 text-[12px] transition-colors ${p.status === s ? 'bg-white text-slate-900 font-medium shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  {cap(s)}
                </button>
              ))}
            </div>
            <label className="mt-3 flex items-center justify-between gap-3 cursor-pointer">
              <span>
                <span className="block text-[13px] text-slate-900">Verified badge</span>
                <span className="block text-[12px] text-slate-500">Shown on the listing card and in the Verified filter</span>
              </span>
              <button type="button" role="switch" aria-checked={!!p.isVerified} onClick={() => actions.setVerified(p, !p.isVerified)}
                className={`relative shrink-0 w-10 h-6 rounded-full transition-colors ${p.isVerified ? 'bg-teal-700' : 'bg-slate-300'}`}>
                <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${p.isVerified ? 'translate-x-4' : ''}`} />
              </button>
            </label>
          </Section>}

          {/* Facts */}
          <Section title="Details">
            <div className="grid grid-cols-2 gap-2">
              <Fact label="Type" value={cap(p.propertyType || '')} />
              <Fact label="BHK" value={p.bhk ? `${p.bhk} BHK` : ''} />
              <Fact label="Size" value={p.sqft ? `${nf(p.sqft)} sq ft` : ''} />
              <Fact label="Furnishing" value={p.furnishing ? cap(String(p.furnishing).replace(/-/g, ' ')) : ''} />
              <Fact label="Floor" value={floorText(p)} />
              <Fact label="Bathrooms" value={p.bathrooms ?? ''} />
              <Fact label="Balconies" value={p.balconies ?? ''} />
              <Fact label="Facing" value={p.facing || ''} />
              <Fact label="Parking" value={p.parkingType ? cap(p.parkingType) : p.parking ? 'Yes' : ''} />
              <Fact label="Age" value={p.ageRange || ''} />
              <Fact label="Possession" value={p.possessionStatus ? cap(p.possessionStatus.replace(/_/g, ' ')) : ''} />
              <Fact label="For" value={p.familyOrBachelors ? cap(p.familyOrBachelors) : ''} />
              <Fact label="Maintenance" value={p.maintenanceAmount ? `₹${nf(p.maintenanceAmount)}` : ''} />
              <Fact label="Available from" value={p.availableFrom || ''} />
            </div>
          </Section>

          {/* Contact */}
          <Section title="Contact">
            <div className="flex items-center gap-3">
              <span className="grid place-items-center w-10 h-10 rounded-full bg-slate-100 text-[13px] font-semibold text-slate-600 shrink-0">
                {(p.contactName || '?').trim().charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium text-slate-900 truncate">{p.contactName || 'No name'}</div>
                <div className="text-[12px] text-slate-500">{phone ? `+91 ${phone}` : 'No phone'} · {p.listingType === 'owner' ? 'Owner' : cap(p.listingType || 'Broker')}</div>
              </div>
            </div>
            {phone && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <a href={`tel:+91${phone}`} className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-slate-200 text-[13px] text-slate-700 hover:bg-slate-50">
                  <AdminIcon name="phone" className="w-4 h-4" /> Call
                </a>
                <a href={`https://wa.me/91${phone}`} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-emerald-200 text-[13px] text-emerald-700 hover:bg-emerald-50">
                  <AdminIcon name="inbox" className="w-4 h-4" /> WhatsApp
                </a>
              </div>
            )}
          </Section>

          {description && (
            <Section title="Description">
              <p className={`text-[13px] leading-relaxed text-slate-600 whitespace-pre-line ${moreText ? '' : 'line-clamp-4'}`}>{description}</p>
              {description.length > 240 && (
                <button type="button" onClick={() => setMoreText((v) => !v)} className="mt-1 text-[12px] font-medium text-teal-700 hover:underline">
                  {moreText ? 'Show less' : 'Show more'}
                </button>
              )}
            </Section>
          )}

          {Array.isArray(p.amenities) && p.amenities.length > 0 && (
            <Section title="Amenities">
              <div className="flex flex-wrap gap-1.5">
                {p.amenities.map((a) => <span key={a} className="rounded-md border border-slate-200 px-2 py-0.5 text-[12px] text-slate-600">{a}</span>)}
              </div>
            </Section>
          )}

          {issues.length > 0 && (
            <Section title="Data to check">
              <ul className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 space-y-1">
                {issues.slice(0, 8).map((t) => <li key={t} className="text-[12px] text-amber-900">• {t}</li>)}
              </ul>
            </Section>
          )}

          <Section title="Activity">
            {review ? (
              <dl className="grid grid-cols-2 gap-y-2 text-[13px]">
                <dt className="text-slate-500">Submitted</dt><dd className="text-right text-slate-900">{formatDate(p.submittedAt || p.createdAt) || '—'}</dd>
                <dt className="text-slate-500">Waiting for</dt><dd className="text-right text-slate-900">{timeAgo(p.submittedAt || p.createdAt).replace(' ago', '') || '—'}</dd>
                <dt className="text-slate-500">Photos</dt><dd className="text-right text-slate-900 tabular-nums">{photos.length}</dd>
              </dl>
            ) : (
              <>
                <dl className="grid grid-cols-2 gap-y-2 text-[13px]">
                  <dt className="text-slate-500">Listed</dt><dd className="text-right text-slate-900">{formatDate(p.listedDate || p.createdAt) || '—'}</dd>
                  <dt className="text-slate-500">Added to site</dt><dd className="text-right text-slate-900">{timeAgo(p.createdAt) || '—'}</dd>
                  <dt className="text-slate-500">Last updated</dt><dd className="text-right text-slate-900">{p.updatedAt ? timeAgo(p.updatedAt) : '—'}</dd>
                  <dt className="text-slate-500">Views</dt><dd className="text-right text-slate-900 tabular-nums">{nf(p.views)}</dd>
                  <dt className="text-slate-500">Source</dt><dd className="text-right text-slate-900">{cap(p.source || 'probroker')}</dd>
                </dl>
                <button type="button" onClick={() => actions.remove(p)}
                  className="mt-4 w-full h-9 rounded-lg text-[13px] text-red-600 hover:bg-red-50">
                  Delete property
                </button>
              </>
            )}
          </Section>
        </div>

        {/* Sticky action bar (review mode passes its own) */}
        {footer || <footer className="shrink-0 grid grid-cols-[1fr_1fr] gap-2 border-t border-slate-200 bg-white p-3">
          <a href={`/property/${p.slug || p.propertyId}/`} target="_blank" rel="noreferrer"
            className="inline-flex items-center justify-center gap-1.5 h-10 rounded-lg border border-slate-200 text-[13px] font-medium text-slate-700 hover:bg-slate-50">
            <AdminIcon name="external" className="w-4 h-4" /> View live
          </a>
          <button type="button" onClick={() => actions.edit(p)}
            className="inline-flex items-center justify-center gap-1.5 h-10 rounded-lg bg-teal-700 text-[13px] font-medium text-white hover:bg-teal-800">
            <AdminIcon name="page" className="w-4 h-4" /> Edit property
          </button>
        </footer>}
      </aside>
    </>
  );
}
