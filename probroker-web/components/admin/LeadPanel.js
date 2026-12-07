'use client';

import AdminIcon from './AdminIcon';
import { listingTitle, listingPrice, timeAgo } from './dashboardFormat';
import { formatDate } from '@/lib/format';

// Right-side lead card for /admin/inquiries: contact actions, follow-up status, the message, and
// the property the lead is about. Docked beside the list on xl, a slide-over below.

export const LEAD_STATUS = {
  new: { label: 'New', cls: 'bg-blue-50 text-blue-700 ring-blue-600/20' },
  contacted: { label: 'Contacted', cls: 'bg-amber-50 text-amber-800 ring-amber-600/20' },
  closed: { label: 'Closed', cls: 'bg-slate-100 text-slate-600 ring-slate-500/20' },
};
export function LeadStatusPill({ status }) {
  const s = LEAD_STATUS[status] || LEAD_STATUS.new;
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap ${s.cls}`}>{s.label}</span>;
}

export const digits10 = (s) => { const d = String(s || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
export function initialsOf(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
// Decorative avatar backgrounds; the name next to the avatar carries identity.
export const AVATAR_TONES = ['bg-teal-50 text-teal-700', 'bg-amber-50 text-amber-700', 'bg-blue-50 text-blue-700', 'bg-violet-50 text-violet-700', 'bg-rose-50 text-rose-700'];

function Row({ label, children }) {
  return (
    <>
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right text-slate-900 min-w-0 truncate">{children}</dd>
    </>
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

export default function LeadPanel({ lead, index, total, onClose, onPrev, onNext, onStatus, searchHref }) {
  const phone = digits10(lead.phone);
  const p = lead.property;
  const thumb = p && (p.photos || []).find(Boolean);
  const waText = encodeURIComponent(`Hi ${lead.name || ''}, this is AllFlats about your enquiry${p ? ` for ${listingTitle(p)}` : ''}.`);

  return (
    <>
      <div className="fixed inset-0 z-[55] bg-slate-900/30 xl:hidden" onClick={onClose} />
      <aside
        aria-label={`Inquiry from ${lead.name || 'lead'}`}
        className="fixed inset-y-0 right-0 z-[60] w-full max-w-md bg-white shadow-2xl flex flex-col animate-fade-in
                   xl:inset-auto xl:z-auto xl:sticky xl:top-20 xl:w-[360px] 2xl:w-[400px] xl:max-w-none xl:shrink-0 xl:h-[calc(100vh-7rem)] xl:rounded-xl xl:border xl:border-slate-200 xl:shadow-none overflow-hidden"
      >
        <header className="flex items-center gap-2 px-4 h-12 border-b border-slate-200 shrink-0">
          <span className="text-[12px] text-slate-400 tabular-nums">{Number(index).toLocaleString('en-IN')} / {Number(total).toLocaleString('en-IN')}</span>
          <div className="ml-auto flex items-center gap-0.5">
            <button type="button" onClick={onPrev || undefined} disabled={!onPrev} aria-label="Previous inquiry (↑)" title="Previous (↑)"
              className="grid place-items-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent">
              <AdminIcon name="chevronDown" className="w-4 h-4 rotate-180" />
            </button>
            <button type="button" onClick={onNext || undefined} disabled={!onNext} aria-label="Next inquiry (↓)" title="Next (↓)"
              className="grid place-items-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent">
              <AdminIcon name="chevronDown" className="w-4 h-4" />
            </button>
            <button type="button" onClick={onClose} aria-label="Close (Esc)" title="Close (Esc)" className="grid place-items-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100">
              <AdminIcon name="close" className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          {/* Who */}
          <div className="px-5 pt-5 pb-4">
            <div className="flex items-center gap-3">
              <span className={`grid place-items-center w-12 h-12 rounded-full text-[15px] font-semibold shrink-0 ${AVATAR_TONES[(lead.name || '').length % AVATAR_TONES.length]}`}>
                {initialsOf(lead.name)}
              </span>
              <div className="min-w-0">
                <h2 className="text-[17px] font-semibold text-slate-900 truncate">{lead.name || 'No name'}</h2>
                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                  <LeadStatusPill status={lead.status} />
                  {lead.phoneVerified
                    ? <span className="inline-flex items-center gap-0.5 rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-700"><AdminIcon name="check" className="w-3 h-3" strokeWidth={2.5} />OTP verified</span>
                    : <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">Not verified</span>}
                </div>
              </div>
            </div>

            <div className="mt-4 text-[15px] font-medium text-slate-900 tabular-nums">{phone ? `+91 ${phone}` : lead.phone || 'No phone'}</div>
            {lead.email && <a href={`mailto:${lead.email}`} className="block text-[13px] text-slate-500 hover:text-teal-700 truncate">{lead.email}</a>}

            <div className="mt-3 grid grid-cols-3 gap-2">
              <a href={phone ? `tel:+91${phone}` : undefined} aria-disabled={!phone}
                className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-teal-700 text-[13px] font-medium text-white hover:bg-teal-800 ${phone ? '' : 'pointer-events-none opacity-40'}`}>
                <AdminIcon name="phone" className="w-4 h-4" /> Call
              </a>
              <a href={phone ? `https://wa.me/91${phone}?text=${waText}` : undefined} target="_blank" rel="noreferrer" aria-disabled={!phone}
                className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-emerald-200 text-[13px] text-emerald-700 hover:bg-emerald-50 ${phone ? '' : 'pointer-events-none opacity-40'}`}>
                WhatsApp
              </a>
              <a href={lead.email ? `mailto:${lead.email}` : undefined} aria-disabled={!lead.email}
                className={`inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-slate-200 text-[13px] text-slate-700 hover:bg-slate-50 ${lead.email ? '' : 'pointer-events-none opacity-40'}`}>
                Email
              </a>
            </div>
          </div>

          {/* Follow-up status */}
          <Section title="Follow-up">
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
              {Object.entries(LEAD_STATUS).map(([s, { label }]) => (
                <button key={s} type="button" onClick={() => onStatus(s)}
                  className={`rounded-md py-1.5 text-[12.5px] transition-colors ${lead.status === s ? 'bg-white text-slate-900 font-medium shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[12px] text-slate-400">Press C to mark as contacted.</p>
          </Section>

          {/* Message */}
          <Section title="Message">
            {lead.message
              ? <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-700 whitespace-pre-line">{lead.message}</p>
              : <p className="text-[13px] text-slate-400">No message was left.</p>}
            <dl className="mt-3 grid grid-cols-2 gap-y-2 text-[13px]">
              {lead.budget && <Row label="Budget">{lead.budget}</Row>}
              {lead.visitDate && <Row label="Visit date">{lead.visitDate}</Row>}
              <Row label="Received">{formatDate(lead.createdAt)} · {timeAgo(lead.createdAt)}</Row>
            </dl>
          </Section>

          {/* Property */}
          <Section title="Interested in">
            {p ? (
              <div className="rounded-lg border border-slate-200 overflow-hidden">
                <div className="flex gap-3 p-3">
                  <span className="w-16 h-12 rounded-md overflow-hidden bg-slate-100 shrink-0 grid place-items-center text-slate-400">
                    {thumb
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={thumb} alt="" className="w-full h-full object-cover" />
                      : <AdminIcon name={p.category === 'commercial' ? 'office' : 'home'} className="w-5 h-5" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-slate-900 leading-snug">{listingTitle(p)}</div>
                    <div className="text-[12px] text-slate-500 truncate">{[p.areaName, p.cityName].filter(Boolean).join(', ')}</div>
                    <div className="text-[13px] font-semibold text-slate-900 tabular-nums mt-0.5">{listingPrice(p)}</div>
                  </div>
                </div>
                <div className="grid grid-cols-2 border-t border-slate-200 text-[12.5px]">
                  <a href={`/admin/listings?q=${encodeURIComponent(p.propertyId)}&open=${encodeURIComponent(p.propertyId)}`}
                    className="inline-flex items-center justify-center gap-1 py-2 text-slate-700 hover:bg-slate-50 border-r border-slate-200">
                    Open in Properties
                  </a>
                  <a href={`/property/${p.slug || p.propertyId}/`} target="_blank" rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1 py-2 text-slate-700 hover:bg-slate-50">
                    View live <AdminIcon name="external" className="w-3.5 h-3.5" />
                  </a>
                </div>
                {p.contactName && (
                  <div className="border-t border-slate-200 px-3 py-2 text-[12px] text-slate-500">
                    Listed by <span className="text-slate-700">{p.contactName}</span>
                    {digits10(p.contactPhone) && <> · <a href={`tel:+91${digits10(p.contactPhone)}`} className="hover:text-teal-700 tabular-nums">+91 {digits10(p.contactPhone)}</a></>}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[13px] text-slate-500">
                {lead.propertyId
                  ? <>Property <span className="font-mono">{lead.propertyId}</span> is no longer listed.</>
                  : 'General enquiry, not about one property.'}
              </p>
            )}
          </Section>

          {lead.phoneInquiries > 1 && (
            <Section title="History">
              <a href={searchHref(phone || lead.phone)} className="flex items-center justify-between rounded-lg bg-violet-50 px-3 py-2.5 text-[13px] text-violet-800 hover:bg-violet-100">
                This number sent {lead.phoneInquiries} inquiries
                <AdminIcon name="arrowRight" className="w-4 h-4" />
              </a>
            </Section>
          )}
        </div>

        {/* Quick follow-up */}
        <footer className="shrink-0 grid grid-cols-2 gap-2 border-t border-slate-200 bg-white p-3">
          <button type="button" onClick={() => onStatus('closed')} disabled={lead.status === 'closed'}
            className="inline-flex items-center justify-center h-10 rounded-lg border border-slate-200 text-[13px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40">
            Close lead
          </button>
          <button type="button" onClick={() => onStatus('contacted')} disabled={lead.status === 'contacted'}
            className="inline-flex items-center justify-center gap-1.5 h-10 rounded-lg bg-teal-700 text-[13px] font-medium text-white hover:bg-teal-800 disabled:opacity-40">
            <AdminIcon name="check" className="w-4 h-4" strokeWidth={2.25} /> Mark contacted
          </button>
        </footer>
      </aside>
    </>
  );
}
