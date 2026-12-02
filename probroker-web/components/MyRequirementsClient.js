'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { clientFetch, clientFetchJson } from '@/lib/api';
import { fmtPrice } from '@/lib/format';
import { CITIES } from '@/lib/config';
import EditRequirementModal from './EditRequirementModal';

const LOGIN_HREF = '/auth/login/?next=%2Fmy-requirements%2F';
const GRID = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4';
const COMMERCIAL = ['office', 'shop', 'showroom', 'warehouse'];

const STATUS_TEXT = { new: 'Received', contacted: 'Contacted', matched: 'Matched', closed: 'Closed' };

const cap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '');
const cityName = (slug) => CITIES.find((c) => c.slug === slug)?.name || cap(slug);

// Short, readable reference for the requirement, e.g. "REQ-3F9A1C".
const codeOf = (r) => `REQ-${String(r.id || '').replace(/-/g, '').slice(0, 6).toUpperCase()}`;

function titleOf(r) {
  const what = [r.bhk && `${r.bhk === '5' ? '5+' : r.bhk} BHK`, cap(r.property_type) || 'Property'].filter(Boolean).join(' ');
  return r.area ? `${what} in ${r.area}` : what;
}

function budgetOf(r) {
  const min = Number(r.budget_min) || 0;
  const max = Number(r.budget_max) || 0;
  const suffix = r.type === 'rent' ? '/mo' : '';
  if (min && max) return `${fmtPrice(min)} – ${fmtPrice(max)}${suffix}`;
  if (max) return `Up to ${fmtPrice(max)}${suffix}`;
  if (min) return `From ${fmtPrice(min)}${suffix}`;
  return 'Any budget';
}

function dateOf(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

const ICONS = {
  tag: 'M3 12.5V4a1 1 0 011-1h8.5L21 11.5 12.5 20 3 12.5zM7.5 7.5h.01',
  pin: 'M12 21s-7-7.6-7-12a7 7 0 1114 0c0 4.4-7 12-7 12zm0-9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z',
  calendar: 'M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z',
  home: 'M3 10.5L12 4l9 6.5M5 9v11h14V9M10 20v-5h4v5',
  note: 'M8 6h11M8 12h11M8 18h7M4 6h.01M4 12h.01M4 18h.01',
  edit: 'M15.2 5.2l3.6 3.6M4 20l4.2-.9L19.6 7.7a1.5 1.5 0 000-2.1l-1.2-1.2a1.5 1.5 0 00-2.1 0L4.9 15.8 4 20z',
  trash: 'M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3',
};

function Icon({ name, className = 'w-[18px] h-[18px]' }) {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

function Row({ icon, children }) {
  return (
    <div className="flex items-center gap-2 text-[13px] text-gray-600 min-w-0">
      <span className="text-gray-400"><Icon name={icon} className="w-4 h-4" /></span>
      <span className="truncate">{children}</span>
    </div>
  );
}

function RequirementCard({ r, onEdit, onDelete, deleting }) {
  const category = COMMERCIAL.includes(r.property_type) ? 'Commercial' : 'Residential';
  const location = [r.area, cityName(r.city)].filter(Boolean).join(', ') || 'Any location';
  const what = [cap(r.property_type) || 'Any property', r.bhk && `${r.bhk === '5' ? '5+' : r.bhk} BHK`].filter(Boolean).join(', ');
  const posted = dateOf(r.createdAt);

  return (
    <li className="bg-white border border-gray-200/80 rounded-2xl p-4 flex flex-col shadow-card">
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="rounded-full bg-primary-50 text-primary text-[11px] font-bold tracking-wide px-3 py-1">{codeOf(r)}</span>
        <span className="text-[12px] font-semibold text-gray-500">{STATUS_TEXT[r.status] || cap(r.status) || 'Received'}</span>
      </div>

      <h2 className="text-[16px] font-bold text-gray-900 leading-snug line-clamp-2">{titleOf(r)}</h2>

      <div className="mt-3 space-y-2">
        <Row icon="tag">{category} {r.type === 'rent' ? 'Rent' : 'Buy'}</Row>
        <Row icon="pin">{location}</Row>
        {posted && <Row icon="calendar">Posted: {posted}</Row>}
        <Row icon="home">{what}</Row>
        {r.notes && <Row icon="note">{r.notes}</Row>}
      </div>

      <p className="mt-3 mb-4 text-[16px] font-extrabold text-gray-900">{budgetOf(r)}</p>

      <div className="mt-auto pt-3 border-t border-gray-100 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onEdit(r)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 py-2 text-sm font-semibold text-gray-700 hover:border-primary hover:text-primary transition"
        >
          <Icon name="edit" className="w-4 h-4" />
          Edit
        </button>
        <button
          type="button"
          onClick={() => onDelete(r)}
          disabled={deleting}
          className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200 py-2 text-sm font-semibold text-gray-700 hover:border-red-300 hover:text-red-600 transition disabled:opacity-50"
        >
          {deleting ? <span className="w-4 h-4 border-2 border-gray-300 border-t-gray-600 rounded-full animate-spin" /> : <Icon name="trash" className="w-4 h-4" />}
          Delete
        </button>
      </div>
    </li>
  );
}

function Skeleton() {
  return (
    <ul className={GRID} aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="bg-white border border-gray-100 rounded-2xl p-5 space-y-3">
          <div className="flex justify-between"><div className="h-6 w-20 bg-gray-100 rounded-full animate-pulse" /><div className="h-5 w-16 bg-gray-100 rounded animate-pulse" /></div>
          <div className="h-6 w-3/4 bg-gray-100 rounded animate-pulse" />
          <div className="h-4 w-1/2 bg-gray-100 rounded animate-pulse" />
          <div className="h-4 w-2/3 bg-gray-100 rounded animate-pulse" />
          <div className="h-11 bg-gray-100 rounded-xl animate-pulse" />
        </li>
      ))}
    </ul>
  );
}

export default function MyRequirementsClient() {
  const router = useRouter();
  const [state, setState] = useState({ status: 'loading', items: [] });
  const [editing, setEditing] = useState(null);
  const [deletingId, setDeletingId] = useState('');
  const [notice, setNotice] = useState('');
  const alive = useRef(true);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setState((s) => ({ ...s, status: 'loading' }));
    try {
      const res = await clientFetch('/my-requirements', { cache: 'no-store' });
      if (res.status === 401) {
        router.replace(LOGIN_HREF);
        return;
      }
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) throw new Error();
      if (alive.current) setState({ status: 'ready', items: body.requirements || [] });
    } catch {
      if (alive.current && !quiet) setState({ status: 'error', items: [] });
    }
  }, [router]);

  useEffect(() => {
    alive.current = true;
    load();
    return () => { alive.current = false; };
  }, [load]);

  const closeEditor = useCallback(() => setEditing(null), []);
  const handleSaved = useCallback(() => {
    load(true);
    setTimeout(() => { if (alive.current) setEditing(null); }, 700);
  }, [load]);
  const handleAuthExpired = useCallback(() => router.replace(LOGIN_HREF), [router]);

  async function handleDelete(r) {
    if (!window.confirm('Delete this requirement? This cannot be undone.')) return;
    setNotice('');
    setDeletingId(r.id);
    try {
      await clientFetchJson(`/my-requirements/${encodeURIComponent(r.id)}/delete`, { method: 'POST' });
      setState((s) => ({ ...s, items: s.items.filter((x) => x.id !== r.id) }));
    } catch (err) {
      if (err.status === 401) { handleAuthExpired(); return; }
      setNotice(err.message || 'Could not delete the requirement.');
    } finally {
      setDeletingId('');
    }
  }

  if (state.status === 'loading') return <Skeleton />;

  if (state.status === 'error') {
    return (
      <div className="bg-white border border-gray-200/80 rounded-2xl p-8 text-center">
        <p className="text-gray-700 font-semibold">We couldn’t load your requirements.</p>
        <button type="button" onClick={() => window.location.reload()} className="btn-outline mt-4 !py-2">Try again</button>
      </div>
    );
  }

  if (state.items.length === 0) {
    return (
      <div className="bg-white border border-dashed border-gray-300 rounded-2xl px-6 py-12 text-center">
        <span className="mx-auto w-12 h-12 rounded-full bg-primary-50 text-primary flex items-center justify-center">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
        </span>
        <h2 className="mt-4 text-lg font-bold">No requirements yet</h2>
        <p className="mt-1 text-sm text-gray-500 max-w-sm mx-auto">
          Tell us what you’re looking for and we’ll match you with the right properties. Requirements posted with your registered mobile number show up here.
        </p>
        <Link href="/submit-requirement/" className="btn-primary mt-5 !py-2.5">Post a requirement</Link>
      </div>
    );
  }

  return (
    <>
      <p className="text-sm text-gray-500 mb-4">
        {state.items.length} requirement{state.items.length === 1 ? '' : 's'} posted with your mobile number
      </p>
      {notice && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2 mb-4" role="alert">{notice}</p>}
      <ul className={GRID}>
        {state.items.map((r) => (
          <RequirementCard key={r.id} r={r} onEdit={setEditing} onDelete={handleDelete} deleting={deletingId === r.id} />
        ))}
      </ul>
      {editing && (
        <EditRequirementModal requirement={editing} onClose={closeEditor} onSaved={handleSaved} onAuthExpired={handleAuthExpired} />
      )}
    </>
  );
}
