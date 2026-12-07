'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';
import { timeAgo } from './dashboardFormat';
import { CONTROL, nf, Tabs, Pill, Switch, useToast } from './sheetKit';

// /admin/redirects: add a redirect in one row, then a searchable list with an on/off switch.

export default function RedirectsBoard({ redirects, error }) {
  const router = useRouter();
  const [list, setList] = useState(redirects);
  const [form, setForm] = useState({ source_url: '', destination_url: '', redirect_type: '301' });
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [tab, setTab] = useState('');
  const [q, setQ] = useState('');
  const [toastNode, toast] = useToast();
  useEffect(() => setList(redirects), [redirects]);

  const counts = { all: list.length, on: list.filter((r) => r.is_active).length };
  counts.off = counts.all - counts.on;
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return list.filter((r) => (!tab || (tab === 'on' ? r.is_active : !r.is_active))
      && (!needle || `${r.source_url} ${r.destination_url}`.toLowerCase().includes(needle)));
  }, [list, tab, q]);

  async function add(e) {
    e.preventDefault();
    setFormErr('');
    if (!form.source_url.trim()) { setFormErr('Enter the old URL to redirect from.'); return; }
    setSaving(true);
    try {
      await clientFetchJson('/admin/redirects/add', { method: 'POST', body: JSON.stringify({ ...form, destination_url: form.destination_url.trim() || '/' }) });
      setForm({ source_url: '', destination_url: '', redirect_type: form.redirect_type });
      toast('Redirect added');
      router.refresh();
    } catch (err) {
      setFormErr(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggle(r) {
    setBusyId(r.id);
    setList((l) => l.map((x) => (x.id === r.id ? { ...x, is_active: !x.is_active } : x)));
    try {
      await clientFetchJson(`/admin/redirects/${r.id}/toggle`, { method: 'POST' });
      toast(r.is_active ? 'Redirect turned off' : 'Redirect turned on');
      router.refresh();
    } catch (err) {
      setList((l) => l.map((x) => (x.id === r.id ? { ...x, is_active: r.is_active } : x)));
      toast(err.message, true);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(r) {
    if (!window.confirm(`Delete the redirect from ${r.source_url}?`)) return;
    setBusyId(r.id);
    try {
      await clientFetchJson(`/admin/redirects/${r.id}/delete`, { method: 'POST' });
      setList((l) => l.filter((x) => x.id !== r.id));
      toast('Redirect deleted');
      router.refresh();
    } catch (err) {
      toast(err.message, true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3 max-w-5xl">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load redirects: {error}</div>}

      {/* Add */}
      <form onSubmit={add} className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <div className="flex flex-col md:flex-row md:items-end gap-2">
          <label className="flex-1 min-w-0">
            <span className="block text-[12px] font-medium text-slate-600 mb-1">From (old URL)</span>
            <input value={form.source_url} onChange={(e) => setForm({ ...form, source_url: e.target.value })} placeholder="/old-page/" className={`${CONTROL} w-full font-mono`} />
          </label>
          <span className="hidden md:grid place-items-center h-9 text-slate-400" aria-hidden="true">→</span>
          <label className="flex-1 min-w-0">
            <span className="block text-[12px] font-medium text-slate-600 mb-1">To (new URL)</span>
            <input value={form.destination_url} onChange={(e) => setForm({ ...form, destination_url: e.target.value })} placeholder="/new-page/  (blank = home page)" className={`${CONTROL} w-full font-mono`} />
          </label>
          <label className="md:w-40">
            <span className="block text-[12px] font-medium text-slate-600 mb-1">Type</span>
            <select value={form.redirect_type} onChange={(e) => setForm({ ...form, redirect_type: e.target.value })} className={`${CONTROL} w-full`}>
              <option value="301">301 · Permanent</option>
              <option value="302">302 · Temporary</option>
            </select>
          </label>
          <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-teal-700 px-4 text-[13px] font-medium text-white hover:bg-teal-800 disabled:opacity-60">
            <AdminIcon name="plus" className="w-4 h-4" /> {saving ? 'Adding…' : 'Add'}
          </button>
        </div>
        {formErr
          ? <p className="mt-2 text-[12px] text-red-600">{formErr}</p>
          : <p className="mt-2 text-[12px] text-slate-500">Use 301 when a page has moved for good (keeps its Google ranking). Full links like https://allflats.in/old/ are fine too.</p>}
      </form>

      {/* List */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <Tabs tabs={[{ value: '', label: 'All', count: counts.all }, { value: 'on', label: 'On', count: counts.on }, { value: 'off', label: 'Off', count: counts.off }]}
          active={tab} onSelect={setTab}
          right={(
            <div className="relative w-48 sm:w-64 py-1.5">
              <svg className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m20 20-3.5-3.5" /></svg>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search URLs…" className={`${CONTROL} h-8 w-full pl-8`} />
            </div>
          )} />

        {rows.length === 0 ? (
          <div className="py-14 text-center">
            <AdminIcon name="redirect" className="w-8 h-8 mx-auto text-slate-300" />
            <p className="mt-2 text-sm text-slate-600">{list.length ? 'No redirects match.' : 'No redirects yet. Add one above.'}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className={`flex items-center gap-3 px-3 sm:px-4 py-2.5 ${r.is_active ? '' : 'bg-slate-50/60'}`}>
                <Switch on={!!r.is_active} onChange={() => toggle(r)} disabled={busyId === r.id} label={r.is_active ? 'On: click to turn off' : 'Off: click to turn on'} />
                <div className={`min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-x-2 gap-y-0.5 font-mono text-[13px] ${r.is_active ? 'text-slate-800' : 'text-slate-400'}`}>
                  <a href={r.source_url} target="_blank" rel="noreferrer" className="truncate hover:underline" title={`Test: open ${r.source_url}`}>{r.source_url}</a>
                  <span className="hidden sm:inline text-slate-400" aria-hidden="true">→</span>
                  <span className="truncate text-slate-500"><span className="sm:hidden text-slate-400">→ </span>{r.destination_url}</span>
                </div>
                <Pill tone={r.redirect_type === '302' ? 'amber' : 'blue'}>{r.redirect_type}</Pill>
                <span className="hidden md:block w-24 text-right text-[12px] text-slate-400">{timeAgo(r.createdAt)}</span>
                <button type="button" onClick={() => remove(r)} disabled={busyId === r.id} aria-label={`Delete redirect from ${r.source_url}`} title="Delete"
                  className="grid place-items-center w-8 h-8 rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600">
                  <AdminIcon name="close" className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-slate-200 px-4 py-2 text-[12px] text-slate-500 tabular-nums">
          {rows.length === list.length ? `${nf(list.length)} redirect${list.length === 1 ? '' : 's'}` : `${nf(rows.length)} of ${nf(list.length)}`}
        </div>
      </div>
      {toastNode}
    </div>
  );
}
