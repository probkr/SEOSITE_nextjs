'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import { AD_EVERY, AD_PLACEMENTS, AD_POSITIONS, IMAGE_UPLOAD_URL } from '@/lib/ads';
import { AdCard } from '@/components/AdSlot';
import AdminIcon from './AdminIcon';
import { INPUT, LABEL, nf, Tabs, Pill, Switch, Modal, useToast } from './sheetKit';

// /admin/ads: ad cards in a grid (picture, on/off switch, clicks). "New ad" / "Edit" open one
// popup with the form and a live preview.

const ALL_PLACES = AD_PLACEMENTS.map((p) => p.value);
const EMPTY = { id: '', title: '', link_url: '', image_url: '', placements: ALL_PLACES, position: 'feed', priority: 0, is_active: true };
const posInfo = (v) => AD_POSITIONS.find((p) => p.value === v) || AD_POSITIONS[0];
const typeOf = (ad) => (ad.positions?.length === 1 ? ad.positions[0] : 'both');
const typeLabel = (t) => (t === 'both' ? 'Both places' : posInfo(t).label);
const host = (u) => { try { return u.startsWith('/') ? `allflats.in${u}` : new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

export default function AdsBoard({ ads, error }) {
  const router = useRouter();
  const [list, setList] = useState(ads);
  const [tab, setTab] = useState('');
  const [editing, setEditing] = useState(null); // null | ad form
  const [busyId, setBusyId] = useState(null);
  const [toastNode, toast] = useToast();
  useEffect(() => setList(ads), [ads]);

  const count = (t) => list.filter((a) => typeOf(a) === t || typeOf(a) === 'both').length;
  const tabs = [
    { value: '', label: 'All ads', count: list.length },
    { value: 'feed', label: 'Between cards', count: count('feed') },
    { value: 'sidebar', label: 'Right side', count: count('sidebar') },
  ];
  const rows = list.filter((a) => !tab || typeOf(a) === tab || typeOf(a) === 'both');
  const live = list.filter((a) => a.is_active).length;

  async function toggle(ad) {
    setBusyId(ad.id);
    setList((l) => l.map((x) => (x.id === ad.id ? { ...x, is_active: !x.is_active } : x)));
    try {
      await clientFetchJson(`/admin/ads/${ad.id}/toggle`, { method: 'POST' });
      toast(ad.is_active ? 'Ad turned off' : 'Ad is live');
      router.refresh();
    } catch (e) {
      setList((l) => l.map((x) => (x.id === ad.id ? { ...x, is_active: ad.is_active } : x)));
      toast(e.message, true);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(ad) {
    if (!window.confirm(ad.title ? `Delete the ad "${ad.title}"?` : 'Delete this ad?')) return;
    setBusyId(ad.id);
    try {
      await clientFetchJson(`/admin/ads/${ad.id}/delete`, { method: 'POST' });
      setList((l) => l.filter((x) => x.id !== ad.id));
      setEditing(null);
      toast('Ad deleted');
      router.refresh();
    } catch (e) {
      toast(e.message, true);
    } finally {
      setBusyId(null);
    }
  }

  function openEdit(ad) {
    setEditing({
      ...EMPTY, ...ad,
      placements: ad.placements?.length ? ad.placements : ALL_PLACES,
      position: ad.positions?.[0] || 'feed',
    });
  }

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load ads: {error}</div>}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <Tabs tabs={tabs} active={tab} onSelect={setTab}
          right={(
            <>
              <span className="hidden sm:inline text-[12px] text-slate-500">{nf(live)} live</span>
              <button type="button" onClick={() => setEditing({ ...EMPTY, position: tab || 'feed' })}
                className="inline-flex items-center gap-1.5 h-8 rounded-lg bg-teal-700 px-3 text-[13px] font-medium text-white hover:bg-teal-800 whitespace-nowrap">
                <AdminIcon name="plus" className="w-4 h-4" /> New ad
              </button>
            </>
          )} />

        {rows.length === 0 ? (
          <div className="py-16 text-center">
            <AdminIcon name="megaphone" className="w-8 h-8 mx-auto text-slate-300" />
            <p className="mt-2 text-sm text-slate-600">{list.length ? 'No ads of this type.' : 'No ads yet.'}</p>
            <button type="button" onClick={() => setEditing({ ...EMPTY, position: tab || 'feed' })} className="mt-1 text-[13px] text-teal-700 hover:underline">Create an ad</button>
          </div>
        ) : (
          <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {rows.map((ad) => {
              const t = typeOf(ad);
              return (
                <article key={ad.id} className={`group rounded-xl border bg-white overflow-hidden flex flex-col ${ad.is_active ? 'border-slate-200' : 'border-slate-200 opacity-70'}`}>
                  <button type="button" onClick={() => openEdit(ad)} className="relative block bg-slate-100" aria-label={`Edit ${ad.title || 'ad'}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ad.image_url} alt="" loading="lazy" className={`w-full object-cover ${t === 'sidebar' ? 'aspect-[2/1] object-contain bg-slate-100' : 'aspect-[4/1]'}`} />
                    <span className="absolute inset-0 grid place-items-center bg-slate-900/0 text-[13px] font-medium text-white opacity-0 transition group-hover:bg-slate-900/35 group-hover:opacity-100">Edit</span>
                  </button>
                  <div className="flex-1 px-3 pt-2.5 pb-2">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium text-slate-900">{ad.title || <span className="text-slate-400 font-normal">No name</span>}</div>
                        <a href={ad.link_url} target="_blank" rel="noopener noreferrer" className="block truncate text-[12px] text-slate-500 hover:underline">{host(ad.link_url)}</a>
                      </div>
                      <Switch on={!!ad.is_active} onChange={() => toggle(ad)} disabled={busyId === ad.id} label={ad.is_active ? 'Live: click to turn off' : 'Off: click to make live'} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {ad.is_active ? <Pill tone="green">Live</Pill> : <Pill>Off</Pill>}
                      <Pill tone="teal">{typeLabel(t)}</Pill>
                      {ad.priority ? <Pill tone="violet">Priority {ad.priority}</Pill> : null}
                    </div>
                  </div>
                  <footer className="flex items-center justify-between border-t border-slate-100 px-3 py-1.5 text-[12px] text-slate-500">
                    <span><b className="font-semibold text-slate-800 tabular-nums">{nf(ad.clicks)}</b> click{ad.clicks === 1 ? '' : 's'}</span>
                    <span className="flex items-center gap-1">
                      <button type="button" onClick={() => openEdit(ad)} className="rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100">Edit</button>
                      <button type="button" onClick={() => remove(ad)} disabled={busyId === ad.id} className="rounded-md px-2 py-1 text-red-600 hover:bg-red-50">Delete</button>
                    </span>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {editing && (
        <AdForm initial={editing} onClose={() => setEditing(null)} onDelete={editing.id ? () => remove(editing) : null}
          onSaved={(isNew) => { setEditing(null); toast(isNew ? 'Ad created' : 'Ad saved'); router.refresh(); }} />
      )}
      {toastNode}
    </div>
  );
}

function AdForm({ initial, onClose, onSaved, onDelete }) {
  const [form, setForm] = useState(initial);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [linkText, setLinkText] = useState('');
  const [more, setMore] = useState(false);
  const fileRef = useRef(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const pos = posInfo(form.position);

  async function uploadFile(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setErr('Choose an image file'); return; }
    if (file.size > 10 * 1024 * 1024) { setErr('Image too large (max 10MB)'); return; }
    setErr(''); setUploading(true);
    try {
      // 1. File goes straight to the upload service. 2. Only its (encrypted) reply goes to our API.
      const fd = new FormData();
      fd.append('images', file);
      let up;
      try { up = await fetch(IMAGE_UPLOAD_URL, { method: 'POST', body: fd }); } catch { throw new Error('Could not reach the image upload service. Check your internet and try again.'); }
      const data = await up.json().catch(() => null);
      const payload = data?.encrypted ? { encrypted: data.encrypted } : { url: data?.files?.[0]?.url };
      if (!up.ok || !data?.success || (!payload.encrypted && !payload.url)) throw new Error(data?.error || `Image upload failed (${up.status})`);
      const res = await clientFetchJson('/admin/ads/upload-image', { method: 'POST', body: JSON.stringify(payload) });
      set({ image_url: res.url });
    } catch (x) {
      setErr(x.message);
    } finally {
      setUploading(false);
    }
  }

  async function importLink(raw) {
    const url = String(raw || '').trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) { setErr('Paste a link starting with https://'); return; }
    setErr(''); setUploading(true);
    try {
      const res = await clientFetchJson('/admin/ads/import-image', { method: 'POST', body: JSON.stringify({ url }) });
      set({ image_url: res.url });
      setLinkText('');
    } catch (x) {
      setErr(x.message);
    } finally {
      setUploading(false);
    }
  }

  async function save(e) {
    e.preventDefault();
    setErr('');
    if (!form.image_url) { setErr('Add a picture for the ad.'); return; }
    if (!form.link_url.trim()) { setErr('Add the link the ad opens.'); return; }
    if (!form.placements.length) { setErr('Pick at least one place to show the ad.'); return; }
    setSaving(true);
    try {
      const { position, ...rest } = form;
      // Cities and dates no longer limit ads; saving clears any old values.
      await clientFetchJson('/admin/ads/save', { method: 'POST', body: JSON.stringify({ ...rest, positions: [position], cities: [], start_date: '', end_date: '' }) });
      onSaved(!form.id);
    } catch (x) {
      setErr(x.message);
      setSaving(false);
    }
  }

  const togglePlace = (v) => set({ placements: form.placements.includes(v) ? form.placements.filter((x) => x !== v) : [...form.placements, v] });

  return (
    <Modal title={form.id ? 'Edit ad' : 'New ad'} subtitle="Ads show only their picture: put any text inside the image." onClose={onClose} width="max-w-3xl"
      footer={(
        <>
          {onDelete && <button type="button" onClick={onDelete} className="mr-auto h-9 rounded-lg px-3 text-[13px] text-red-600 hover:bg-red-50">Delete</button>}
          <button type="button" onClick={onClose} className="h-9 rounded-lg border border-slate-200 px-4 text-[13px] text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="submit" form="ad-form" disabled={saving || uploading} className="h-9 rounded-lg bg-teal-700 px-4 text-[13px] font-medium text-white hover:bg-teal-800 disabled:opacity-60">
            {saving ? 'Saving…' : form.id ? 'Save' : 'Create ad'}
          </button>
        </>
      )}>
      <form id="ad-form" onSubmit={save} className="grid gap-5 md:grid-cols-[minmax(0,1fr)_260px]">
        <div className="space-y-4">
          {err && <div className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">{err}</div>}

          {/* 1. Where */}
          <div>
            <div className={LABEL}>1. Where should it show?</div>
            <div className="grid grid-cols-2 gap-2">
              {AD_POSITIONS.map((p) => {
                const on = form.position === p.value;
                return (
                  <button key={p.value} type="button" onClick={() => set({ position: p.value })} aria-pressed={on}
                    className={`rounded-lg border p-2.5 text-left ${on ? 'border-teal-600 bg-teal-50/60 ring-1 ring-teal-600' : 'border-slate-200 hover:border-slate-300'}`}>
                    <span className={`block mb-2 rounded bg-slate-200 ${p.value === 'feed' ? 'h-3 w-full' : 'h-8 w-8'}`} aria-hidden="true" />
                    <span className="block text-[13px] font-medium text-slate-800">{p.label}</span>
                    <span className="block text-[11px] text-slate-500">Image {p.size}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Picture */}
          <div>
            <div className={LABEL}>2. Picture <span className="font-normal text-slate-400">(best {pos.size})</span></div>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); uploadFile(e.dataTransfer.files?.[0]); }}
              className="rounded-lg border-2 border-dashed border-slate-200 px-3 py-4 text-center">
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { uploadFile(e.target.files?.[0]); e.target.value = ''; }} />
              <AdminIcon name="upload" className="w-5 h-5 mx-auto text-slate-400" />
              <p className="mt-1 text-[13px] text-slate-600">
                {uploading ? 'Uploading…' : <>Drop an image here or <button type="button" onClick={() => fileRef.current?.click()} className="text-teal-700 font-medium hover:underline">choose a file</button></>}
              </p>
              {form.image_url && !uploading && <p className="text-[12px] text-emerald-700 mt-0.5">✓ Picture added</p>}
            </div>
            <div className="mt-2 flex gap-2">
              <input value={linkText} onChange={(e) => setLinkText(e.target.value)} placeholder="…or paste an image link (https://…)" className={INPUT}
                onPaste={(e) => { const t = e.clipboardData.getData('text').trim(); if (t) { e.preventDefault(); setLinkText(t); importLink(t); } }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); importLink(linkText); } }} />
              <button type="button" onClick={() => importLink(linkText)} disabled={uploading || !linkText.trim()} className="shrink-0 h-10 rounded-lg border border-slate-200 px-3 text-[13px] text-slate-700 hover:bg-slate-50 disabled:opacity-50">Use</button>
            </div>
          </div>

          {/* 3. Link */}
          <div>
            <label className={LABEL} htmlFor="ad-link">3. When clicked, open</label>
            <input id="ad-link" value={form.link_url} onChange={(e) => set({ link_url: e.target.value })} placeholder="https://builder-site.com/project  or  /ahmedabad/bopal/" className={INPUT} />
          </div>

          <div>
            <label className={LABEL} htmlFor="ad-name">Name <span className="font-normal text-slate-400">(optional, for this list and image alt text)</span></label>
            <input id="ad-name" maxLength={100} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Shivalik Parkview – 3 BHK" className={INPUT} />
          </div>

          <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
            <div>
              <div className="text-[13px] font-medium text-slate-800">Live</div>
              <div className="text-[11px] text-slate-500">Shows in every city, every day, until you turn it off.</div>
            </div>
            <Switch on={form.is_active} onChange={(v) => set({ is_active: v })} label="Live" />
          </div>

          <div>
            <button type="button" onClick={() => setMore((m) => !m)} className="inline-flex items-center gap-1 text-[13px] text-slate-600 hover:text-slate-900" aria-expanded={more}>
              <AdminIcon name="chevronDown" className={`w-4 h-4 transition-transform ${more ? 'rotate-180' : ''}`} /> More options
            </button>
            {more && (
              <div className="mt-3 space-y-3">
                <div>
                  <div className={LABEL}>Show on these pages</div>
                  <div className="flex flex-wrap gap-1.5">
                    {AD_PLACEMENTS.map((p) => {
                      const on = form.placements.includes(p.value);
                      return (
                        <button key={p.value} type="button" onClick={() => togglePlace(p.value)} aria-pressed={on} title={p.hint}
                          className={`rounded-full border px-3 py-1 text-[12px] ${on ? 'border-teal-600 bg-teal-50 text-teal-800' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>
                          {on ? '✓ ' : ''}{p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <label className={`${LABEL} mb-0`} htmlFor="ad-priority">Priority</label>
                  <input id="ad-priority" type="number" min={-100} max={100} value={form.priority} onChange={(e) => set({ priority: e.target.value })} className={`${INPUT} w-24`} />
                  <span className="text-[11px] text-slate-500">Higher shows first</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Preview */}
        <div>
          <div className={LABEL}>Preview</div>
          {form.image_url ? (
            <div className="pointer-events-none"><AdCard ad={form} variant={form.position === 'sidebar' ? 'sidebar' : 'row'} /></div>
          ) : (
            <div className={`grid place-items-center rounded-lg border-2 border-dashed border-slate-200 ${pos.aspect} p-2 text-center text-[12px] text-slate-400`}>Add a picture to see the ad</div>
          )}
          <p className="mt-2 text-[11px] text-slate-500">
            {form.position === 'feed' ? `Shows after every ${AD_EVERY} property cards.` : 'Shows beside the property list and on property pages.'}
          </p>
        </div>
      </form>
    </Modal>
  );
}
