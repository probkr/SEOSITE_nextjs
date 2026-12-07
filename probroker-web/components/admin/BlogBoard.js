'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { clientFetchJson } from '@/lib/api';
import AdminIcon from './AdminIcon';
import useElementWidth from './useElementWidth';
import { timeAgo } from './dashboardFormat';
import { CONTROL, nf, Tabs, Pill, SeoChecklist, PanelSection, Stat, SidePanel, useToast, useRowKeys } from './sheetKit';

// /admin/blog: posts list with status tabs, search / category / sort (in memory: the list is small
// and arrives without article bodies), and a right panel with SEO checks and actions.

const rowId = (id) => `post-${id}`;
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function checks(p) {
  const mt = (p.metaTitle || p.title || '').length;
  const md = (p.metaDescription || '').length;
  return [
    ['Featured image', !!p.featuredImage],
    ['Excerpt', !!(p.excerpt || '').trim()],
    [`Meta title${p.metaTitle ? ` (${mt})` : ''}`, !!p.metaTitle && mt <= 65],
    [`Meta description${md ? ` (${md})` : ''}`, md >= 70 && md <= 165],
    ['Category', !!p.category],
    [`Tags${p.tags?.length ? ` (${p.tags.length})` : ''}`, (p.tags || []).length > 0],
  ];
}

export default function BlogBoard({ posts, error }) {
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('newest');
  const [openId, setOpenId] = useState(null);
  const [patches, setPatches] = useState({});
  const [busy, setBusy] = useState(false);
  const [toastNode, toast] = useToast();
  const [cardRef, W] = useElementWidth();

  const all = useMemo(() => posts.map((p) => ({ ...p, ...(patches[p.id] || {}) })), [posts, patches]);
  const categories = useMemo(() => [...new Set(all.map((p) => p.category).filter(Boolean))].sort(), [all]);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = all.filter((p) => (!status || p.status === status) && (!category || p.category === category)
      && (!needle || `${p.title} ${p.slug} ${(p.tags || []).join(' ')}`.toLowerCase().includes(needle)));
    const by = {
      newest: (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      updated: (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
      views: (a, b) => (b.views || 0) - (a.views || 0),
      title: (a, b) => a.title.localeCompare(b.title),
    };
    return list.sort(by[sort]);
  }, [all, status, category, q, sort]);
  const counts = useMemo(() => ({
    all: all.length, published: all.filter((p) => p.status === 'published').length, draft: all.filter((p) => p.status !== 'published').length,
  }), [all]);

  const index = rows.findIndex((r) => r.id === openId);
  const open = index >= 0 ? rows[index] : null;
  const cols = { category: W >= 640, views: W >= 760, date: W >= 880 };
  const close = useCallback(() => setOpenId(null), []);
  useRowKeys({ enabled: true, rows, index, onSelect: setOpenId, onClose: close, rowId });

  async function publish(p, next) {
    setPatches((m) => ({ ...m, [p.id]: { ...m[p.id], status: next } }));
    setBusy(true);
    try {
      const res = await clientFetchJson(`/admin/blog/status/${p.id}`, { method: 'POST', body: JSON.stringify({ status: next }) });
      setPatches((m) => ({ ...m, [p.id]: { ...m[p.id], status: next, publishedAt: res.publishedAt } }));
      toast(next === 'published' ? 'Published: live on the blog' : 'Moved to drafts');
      router.refresh();
    } catch (e) {
      setPatches((m) => ({ ...m, [p.id]: { ...m[p.id], status: p.status } }));
      toast(e.message || 'Could not update', true);
    } finally {
      setBusy(false);
    }
  }

  async function remove(p) {
    if (!window.confirm(`Delete "${p.title}" permanently?`)) return;
    setBusy(true);
    try {
      await clientFetchJson(`/admin/blog/delete/${p.id}`, { method: 'POST' });
      setOpenId(null);
      toast('Post deleted');
      router.refresh();
    } catch (e) {
      toast(e.message || 'Could not delete', true);
    } finally {
      setBusy(false);
    }
  }

  const tabs = [
    { value: '', label: 'All', count: counts.all },
    { value: 'published', label: 'Published', count: counts.published },
    { value: 'draft', label: 'Drafts', count: counts.draft },
  ];
  const filtered = q || category;
  const th = 'sticky top-0 z-10 bg-slate-50 border-b border-slate-200 px-2.5 py-1.5 text-left text-[12px] font-medium text-slate-500 whitespace-nowrap';
  const td = 'px-2.5 py-2 border-b border-slate-100 whitespace-nowrap';

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load posts: {error}</div>}

      <div className="flex gap-4 items-start">
        <div ref={cardRef} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <Tabs tabs={tabs} active={status}
            right={(
              <a href="/admin/blog/new" className="inline-flex items-center gap-1.5 h-8 rounded-lg bg-teal-700 px-3 text-[13px] font-medium text-white hover:bg-teal-800 whitespace-nowrap">
                <AdminIcon name="plus" className="w-4 h-4" /> New post
              </a>
            )}
            onSelect={setStatus} />

          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-2.5 py-2">
            <div className="relative flex-1 min-w-[200px]">
              <svg className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path strokeLinecap="round" d="m20 20-3.5-3.5" /></svg>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, slug or tag…" className={`${CONTROL} w-full pl-8`} />
            </div>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${CONTROL} max-w-[220px]`} aria-label="Category">
              <option value="">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value)} className={CONTROL} aria-label="Sort">
              <option value="newest">Newest first</option>
              <option value="updated">Recently updated</option>
              <option value="views">Most viewed</option>
              <option value="title">Title A–Z</option>
            </select>
            {filtered && <button type="button" onClick={() => { setQ(''); setCategory(''); }} className="text-[13px] text-slate-500 hover:text-slate-800 px-1">Clear</button>}
          </div>

          <div className="overflow-auto h-[calc(100vh-262px)] min-h-[360px]">
            {rows.length === 0 ? (
              <div className="grid place-items-center h-full text-center p-8">
                <div>
                  <AdminIcon name="blog" className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="mt-2 text-sm text-slate-600">{all.length ? 'No posts match.' : 'No blog posts yet.'}</p>
                  <a href="/admin/blog/new" className="mt-1 inline-block text-[13px] text-teal-700 hover:underline">Write a post</a>
                </div>
              </div>
            ) : (
              <table className="w-full text-[13px] border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th className={th}>Post</th>
                    {cols.category && <th className={th}>Category</th>}
                    <th className={th}>Status</th>
                    {cols.views && <th className={`${th} text-right`}>Views</th>}
                    {cols.date && <th className={th}>Published</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => {
                    const on = p.id === openId;
                    return (
                      <tr key={p.id} id={rowId(p.id)} onClick={() => setOpenId(on ? null : p.id)} aria-selected={on}
                        className={`cursor-pointer text-slate-700 ${on ? 'bg-teal-50/70' : 'hover:bg-slate-50'}`}>
                        <td className={`${td} max-w-[420px]`}>
                          <div className="flex items-center gap-3 min-w-0">
                            {p.featuredImage
                              // eslint-disable-next-line @next/next/no-img-element
                              ? <img src={p.featuredImage} alt="" loading="lazy" className="w-14 h-10 rounded-md object-cover bg-slate-100 shrink-0" />
                              : <span className="grid place-items-center w-14 h-10 rounded-md bg-slate-100 text-slate-400 shrink-0"><AdminIcon name="blog" className="w-4 h-4" /></span>}
                            <div className="min-w-0">
                              <div className="truncate font-medium text-slate-900">{p.title}</div>
                              <div className="truncate text-[11px] text-slate-500">
                                {p.readTime} min read · {timeAgo(p.updatedAt || p.createdAt) ? `edited ${timeAgo(p.updatedAt || p.createdAt)}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        {cols.category && <td className={`${td} max-w-[200px] truncate`}>{p.category || <span className="text-slate-300">—</span>}</td>}
                        <td className={td}>{p.status === 'published' ? <Pill tone="green">Published</Pill> : <Pill tone="amber">Draft</Pill>}</td>
                        {cols.views && <td className={`${td} text-right tabular-nums`}>{nf(p.views)}</td>}
                        {cols.date && <td className={`${td} text-[12px] text-slate-500`}>{fmtDate(p.publishedAt) || '—'}</td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div className="border-t border-slate-200 px-2.5 py-2 text-[13px] text-slate-600 tabular-nums">
            {rows.length === all.length ? `${nf(all.length)} post${all.length === 1 ? '' : 's'}` : `${nf(rows.length)} of ${nf(all.length)} posts`}
          </div>
        </div>

        {open && (
          <PostPanel post={open} position={`${index + 1} of ${rows.length}`} busy={busy} onClose={close}
            onPrev={index > 0 ? () => setOpenId(rows[index - 1].id) : null}
            onNext={index < rows.length - 1 ? () => setOpenId(rows[index + 1].id) : null}
            onPublish={(next) => publish(open, next)} onDelete={() => remove(open)} />
        )}
      </div>
      {toastNode}
    </div>
  );
}

function PostPanel({ post: p, position, busy, onClose, onPrev, onNext, onPublish, onDelete }) {
  const published = p.status === 'published';
  const list = checks(p);
  const ok = list.filter(([, v]) => v).length;
  const live = `/blog/${p.slug}`;
  return (
    <SidePanel label={`Post: ${p.title}`} position={position} onClose={onClose} onPrev={onPrev} onNext={onNext}
      footer={(
        <div className="flex gap-2">
          <a href={`/admin/blog/${p.id}/edit`} className="flex-1 inline-flex items-center justify-center h-9 rounded-lg bg-teal-700 text-[13px] font-medium text-white hover:bg-teal-800">Edit post</a>
          {published && <a href={live} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-slate-200 px-3 text-[13px] text-slate-700 hover:bg-slate-50"><AdminIcon name="external" className="w-4 h-4 text-slate-400" /> View live</a>}
        </div>
      )}>
      {p.featuredImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.featuredImage} alt="" className="w-full aspect-[16/9] object-cover bg-slate-100" />
      ) : (
        <div className="mx-5 mt-4 grid place-items-center rounded-lg border border-dashed border-slate-200 py-6 text-[12px] text-slate-500">No featured image</div>
      )}

      <div className="px-5 pt-4 pb-3">
        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
          {published ? <Pill tone="green">Published</Pill> : <Pill tone="amber">Draft</Pill>}
          {p.category && <Pill>{p.category}</Pill>}
        </div>
        <h3 className="text-[17px] font-semibold text-slate-900 leading-snug">{p.title}</h3>
        <p className="text-[12px] text-slate-500 mt-1 break-all">{live}</p>
        {p.excerpt && <p className="mt-2 text-[13px] text-slate-600 line-clamp-3">{p.excerpt}</p>}
      </div>

      <div className="grid grid-cols-2 gap-2 px-5 pb-4">
        <Stat label="Views" value={nf(p.views)} />
        <Stat label="Read time" value={`${p.readTime} min`} />
      </div>

      <PanelSection title="SEO checks" aside={<span className="text-[12px] tabular-nums text-slate-500">{ok}/{list.length}</span>}>
        <SeoChecklist items={list} />
      </PanelSection>

      <PanelSection title="Search preview">
        <div className="rounded-lg border border-slate-200 p-3">
          <div className="text-[14px] text-blue-700 leading-snug line-clamp-1">{p.metaTitle || p.title}</div>
          <div className="text-[12px] text-emerald-700 truncate">allflats.in{live}</div>
          <div className="text-[12px] text-slate-600 mt-0.5 line-clamp-2">{p.metaDescription || p.excerpt || <span className="text-slate-400">No meta description: Google will pick text from the page.</span>}</div>
        </div>
      </PanelSection>

      {p.tags?.length > 0 && (
        <PanelSection title="Tags">
          <div className="flex flex-wrap gap-1.5">{p.tags.map((t) => <span key={t} className="rounded-md bg-slate-100 px-2 py-0.5 text-[12px] text-slate-700">{t}</span>)}</div>
        </PanelSection>
      )}

      <PanelSection title="Details">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
          <div><dt className="text-[11px] text-slate-500">Author</dt><dd className="text-slate-800">{p.author || 'Admin'}</dd></div>
          <div><dt className="text-[11px] text-slate-500">Published</dt><dd className="text-slate-800">{fmtDate(p.publishedAt) || '—'}</dd></div>
          <div><dt className="text-[11px] text-slate-500">Created</dt><dd className="text-slate-800">{fmtDate(p.createdAt) || '—'}</dd></div>
          <div><dt className="text-[11px] text-slate-500">Last edited</dt><dd className="text-slate-800">{timeAgo(p.updatedAt) || '—'}</dd></div>
        </dl>
      </PanelSection>

      <PanelSection title="Actions">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => onPublish(published ? 'draft' : 'published')} disabled={busy}
            className={`h-9 rounded-lg border text-[13px] ${published ? 'border-slate-200 text-slate-700 hover:bg-slate-50' : 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100'}`}>
            {published ? 'Unpublish' : 'Publish now'}
          </button>
          <button type="button" onClick={onDelete} disabled={busy} className="h-9 rounded-lg border border-red-200 text-[13px] text-red-600 hover:bg-red-50">Delete</button>
        </div>
      </PanelSection>
    </SidePanel>
  );
}
