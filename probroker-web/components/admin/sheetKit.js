'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import AdminIcon from './AdminIcon';

// Shared building blocks for the admin sheets (Areas, Societies, Cities…): one look, one behaviour.

export const CONTROL = 'h-9 rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-700 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15';
export const INPUT = 'w-full h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15';
export const LABEL = 'block text-[12px] font-medium text-slate-600 mb-1';
export const nf = (n) => Number(n || 0).toLocaleString('en-IN');
export const cap = (s = '') => String(s).charAt(0).toUpperCase() + String(s).slice(1);

// Builds a URL from current query + overrides; any filter change resets to page 1.
export function makeHref(base, query) {
  return (over = {}) => {
    const next = { ...query, page: '', ...over };
    const qs = new URLSearchParams(Object.entries(next).filter(([k, v]) => v && k !== 'action' && !(k === 'page' && v === '1'))).toString();
    return `${base}${qs ? `?${qs}` : ''}`;
  };
}

// Link tabs (href) for URL filters, or button tabs (onSelect) for in-page filters.
export function Tabs({ tabs, active, href, onSelect, right }) {
  const Tag = onSelect ? 'button' : 'a';
  return (
    <div className="flex items-center gap-1 border-b border-slate-200 px-2.5 overflow-x-auto overflow-y-hidden">
      {tabs.map(({ value, label, count }) => {
        const on = (active || '') === value;
        return (
          <Tag key={value || 'all'} {...(onSelect ? { type: 'button', onClick: () => onSelect(value), 'aria-pressed': on } : { href: href(value) })}
            className={`relative inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-[13px] ${on ? 'text-slate-900 font-medium' : 'text-slate-500 hover:text-slate-800'}`}>
            {label}
            {count !== undefined && <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? 'bg-teal-50 text-teal-700' : 'bg-slate-100 text-slate-500'}`}>{nf(count)}</span>}
            {on && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-teal-700" />}
          </Tag>
        );
      })}
      {right && <div className="ml-auto flex shrink-0 items-center gap-2 pl-3">{right}</div>}
    </div>
  );
}

export function SearchBox({ name = 'q', defaultValue, placeholder }) {
  return (
    <div className="relative flex-1 min-w-[200px]">
      <svg className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m20 20-3.5-3.5" /></svg>
      <input type="search" name={name} defaultValue={defaultValue} placeholder={placeholder} className={`${CONTROL} w-full pl-8`} />
    </div>
  );
}

export function SheetFooter({ page, perPage, total, totalPages, href, onPerPage }) {
  const first = total ? (page - 1) * perPage + 1 : 0;
  const last = Math.min(total, page * perPage);
  const pages = [];
  for (let n = 1; n <= totalPages; n += 1) {
    if (n === 1 || n === totalPages || Math.abs(n - page) <= 1) pages.push(n);
    else if (pages[pages.length - 1] !== '…') pages.push('…');
  }
  const btn = 'inline-grid place-items-center min-w-8 h-8 px-2 rounded-md text-[13px] tabular-nums';
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-2.5 py-2 text-[13px] text-slate-600">
      <div className="flex items-center gap-3">
        <span className="tabular-nums">{nf(first)}–{nf(last)} of {nf(total)}</span>
        {onPerPage && (
          <label className="flex items-center gap-1.5 text-slate-500">
            Rows
            <select defaultValue={String(perPage)} onChange={(e) => onPerPage(e.target.value)} className="h-8 rounded-md border border-slate-200 bg-white px-2 text-[13px]">
              {[20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
      </div>
      {totalPages > 1 && (
        <nav className="flex items-center gap-1" aria-label="Pages">
          {page > 1 ? <a href={href(page - 1)} className={`${btn} border border-slate-200 hover:bg-slate-50`} aria-label="Previous page">‹</a> : <span className={`${btn} border border-slate-100 text-slate-300`}>‹</span>}
          {pages.map((n, i) => (n === '…'
            ? <span key={`g${i}`} className="px-1 text-slate-400">…</span>
            : <a key={n} href={href(n)} aria-current={n === page ? 'page' : undefined} className={`${btn} ${n === page ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'}`}>{nf(n)}</a>))}
          {page < totalPages ? <a href={href(page + 1)} className={`${btn} border border-slate-200 hover:bg-slate-50`} aria-label="Next page">›</a> : <span className={`${btn} border border-slate-100 text-slate-300`}>›</span>}
        </nav>
      )}
    </div>
  );
}

export function Pill({ tone = 'gray', children }) {
  const T = {
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
    blue: 'bg-blue-50 text-blue-700 ring-blue-600/20',
    rose: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    violet: 'bg-violet-50 text-violet-700 ring-violet-600/20',
    teal: 'bg-teal-50 text-teal-700 ring-teal-600/20',
    gray: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  };
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap ${T[tone] || T.gray}`}>{children}</span>;
}

// "4/7" content score as a short bar; low scores read amber so thin pages stand out.
export function SeoMeter({ score, max }) {
  const pct = max ? Math.round((score / max) * 100) : 0;
  const color = pct >= 85 ? 'bg-teal-600' : pct >= 50 ? 'bg-slate-400' : 'bg-amber-500';
  return (
    <span className="inline-flex items-center gap-1.5" title={`${score} of ${max} content fields filled in`}>
      <span className="w-12 h-1.5 rounded-full bg-slate-100 overflow-hidden"><span className={`block h-full rounded-full ${color}`} style={{ width: `${pct}%` }} /></span>
      <span className="text-[12px] tabular-nums text-slate-500">{score}/{max}</span>
    </span>
  );
}

export function SeoChecklist({ items }) {
  return (
    <ul className="grid grid-cols-2 gap-1.5">
      {items.map(([label, ok]) => (
        <li key={label} className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] ${ok ? 'bg-teal-50/60 text-slate-700' : 'bg-amber-50 text-amber-900'}`}>
          {ok
            ? <AdminIcon name="check" className="w-3.5 h-3.5 text-teal-700 shrink-0" strokeWidth={2.5} />
            : <span className="w-3.5 h-3.5 shrink-0 rounded-full border-2 border-amber-400" aria-hidden="true" />}
          <span className="truncate">{label}</span>
          <span className="sr-only">{ok ? 'filled in' : 'missing'}</span>
        </li>
      ))}
    </ul>
  );
}

export function PanelSection({ title, aside, children }) {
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

export function Stat({ label, value, href }) {
  const body = (
    <>
      <div className="text-[18px] font-semibold text-slate-900 tabular-nums leading-tight">{value}</div>
      <div className="text-[11px] text-slate-500">{label}</div>
    </>
  );
  return href
    ? <a href={href} className="rounded-lg bg-slate-50 px-3 py-2.5 hover:bg-slate-100">{body}</a>
    : <div className="rounded-lg bg-slate-50 px-3 py-2.5">{body}</div>;
}

// Right-side panel: docked beside the sheet on xl, slide-over below. Same frame as PropertyPanel.
export function SidePanel({ label, position, onClose, onPrev, onNext, footer, children }) {
  return (
    <>
      <div className="fixed inset-0 z-[55] bg-slate-900/30 xl:hidden" onClick={onClose} />
      <aside aria-label={label}
        className="fixed inset-y-0 right-0 z-[60] w-full max-w-md bg-white shadow-2xl flex flex-col animate-fade-in
                   xl:inset-auto xl:z-auto xl:sticky xl:top-20 xl:w-[360px] 2xl:w-[400px] xl:max-w-none xl:shrink-0 xl:h-[calc(100vh-7rem)] xl:rounded-xl xl:border xl:border-slate-200 xl:shadow-none overflow-hidden">
        <header className="flex items-center gap-2 px-4 h-12 border-b border-slate-200 shrink-0">
          {position && <span className="text-[12px] text-slate-400 tabular-nums">{position}</span>}
          <div className="ml-auto flex items-center gap-0.5">
            <button type="button" onClick={onPrev || undefined} disabled={!onPrev} aria-label="Previous (↑)" title="Previous (↑)"
              className="grid place-items-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent">
              <AdminIcon name="chevronDown" className="w-4 h-4 rotate-180" />
            </button>
            <button type="button" onClick={onNext || undefined} disabled={!onNext} aria-label="Next (↓)" title="Next (↓)"
              className="grid place-items-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent">
              <AdminIcon name="chevronDown" className="w-4 h-4" />
            </button>
            <button type="button" onClick={onClose} aria-label="Close (Esc)" title="Close (Esc)" className="grid place-items-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-100">
              <AdminIcon name="close" className="w-4 h-4" />
            </button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="shrink-0 border-t border-slate-200 bg-white p-3">{footer}</footer>}
      </aside>
    </>
  );
}

// Centered popup (Add forms). Esc / backdrop closes.
export function Modal({ title, subtitle, onClose, children, footer, width = 'max-w-lg' }) {
  const [shown, setShown] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const t = requestAnimationFrame(() => setShown(true));
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { cancelAnimationFrame(t); document.body.style.overflow = overflow; document.removeEventListener('keydown', onKey); };
  }, [onClose]);
  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6">
      <div className={`absolute inset-0 bg-slate-900/50 transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`relative w-full ${width} max-h-[92vh] flex flex-col rounded-2xl bg-white shadow-2xl transition-all duration-200 ${shown ? 'opacity-100 scale-100' : 'opacity-0 scale-95'}`}>
        <header className="flex items-start gap-3 px-5 py-4 border-b border-slate-200 shrink-0">
          <div className="min-w-0 flex-1">
            <h2 className="text-[16px] font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="text-[12px] text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close (Esc)" className="grid place-items-center w-8 h-8 rounded-lg text-slate-500 hover:bg-slate-100">
            <AdminIcon name="close" className="w-4 h-4" />
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="shrink-0 flex justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function useToast() {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);
  const node = toast ? (
    <div role="status" className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-[130] rounded-lg px-4 py-2.5 text-[13px] shadow-lg ${toast.error ? 'bg-red-600 text-white' : 'bg-slate-900 text-white'}`}>{toast.text}</div>
  ) : null;
  return [node, (text, error = false) => setToast({ text, error })];
}

// ↑ / ↓ move between rows, Esc closes; ignored while typing.
export function useRowKeys({ enabled, rows, index, onSelect, onClose, rowId }) {
  useEffect(() => {
    function onKey(e) {
      if (!enabled) return;
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.metaKey || e.ctrlKey) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const r = rows[index + (e.key === 'ArrowDown' ? 1 : -1)];
        if (r) { onSelect(r.id); document.getElementById(rowId(r.id))?.scrollIntoView({ block: 'nearest' }); }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, rows, index, onSelect, onClose, rowId]);
}

// On/off switch (Active / Disabled rows).
export function Switch({ on, onChange, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={label} disabled={disabled}
      onClick={(e) => { e.stopPropagation(); onChange(!on); }}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-teal-600' : 'bg-slate-300'}`}>
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
    </button>
  );
}
