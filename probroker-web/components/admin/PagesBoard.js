'use client';

import { useCallback, useState } from 'react';
import AdminIcon from './AdminIcon';
import useElementWidth from './useElementWidth';
import { timeAgo } from './dashboardFormat';
import { nf, Pill, SeoChecklist, PanelSection, Stat, SidePanel, useRowKeys } from './sheetKit';

// /admin/pages: the site's fixed pages (About, Privacy, Terms, Contact). List + right panel with a
// text preview, SEO checks and a search preview. Keys: ↑ ↓ move, Esc closes.

const rowId = (slug) => `page-${slug}`;

function checks(p) {
  const mt = p.meta_title.length;
  const md = p.meta_description.length;
  return [
    ['Page heading', !!p.page_title],
    [`Content${p.words ? ` (${nf(p.words)} words)` : ''}`, p.words >= 30],
    [`Meta title${mt ? ` (${mt})` : ''}`, mt > 0 && mt <= 65],
    [`Meta description${md ? ` (${md})` : ''}`, md >= 70 && md <= 165],
    [`Schema${p.schemaType ? ` (${p.schemaType})` : ''}`, p.hasSchema],
  ];
}

export default function PagesBoard({ pages, error }) {
  const [openId, setOpenId] = useState(null);
  const [cardRef, W] = useElementWidth();
  const rows = pages.map((p) => ({ ...p, id: p.slug, score: checks(p).filter(([, ok]) => ok).length }));
  const index = rows.findIndex((r) => r.id === openId);
  const open = index >= 0 ? rows[index] : null;
  const cols = { url: W >= 600, words: W >= 720, seo: W >= 820 };
  const close = useCallback(() => setOpenId(null), []);
  useRowKeys({ enabled: true, rows, index, onSelect: setOpenId, onClose: close, rowId });

  const th = 'sticky top-0 z-10 bg-slate-50 border-b border-slate-200 px-3 py-1.5 text-left text-[12px] font-medium text-slate-500 whitespace-nowrap';
  const td = 'px-3 py-2.5 border-b border-slate-100 whitespace-nowrap';

  return (
    <div className="space-y-3">
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">Could not load pages: {error}</div>}

      <div className="flex gap-4 items-start">
        <div ref={cardRef} className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="flex items-center gap-3 border-b border-slate-200 px-3 py-2.5">
            <p className="text-[13px] text-slate-500">Content of the site&apos;s fixed pages. Saved changes show on the site straight away.</p>
          </div>

          {rows.length === 0 ? (
            <div className="grid place-items-center py-16 text-center">
              <div>
                <AdminIcon name="page" className="w-8 h-8 mx-auto text-slate-300" />
                <p className="mt-2 text-sm text-slate-600">No pages found.</p>
              </div>
            </div>
          ) : (
            <table className="w-full text-[13px] border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className={th}>Page</th>
                  {cols.url && <th className={th}>URL</th>}
                  {cols.words && <th className={`${th} text-right`}>Words</th>}
                  {cols.seo && <th className={th}>SEO</th>}
                  <th className={th}>Last updated</th>
                  <th className={`${th} w-24`}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const on = p.id === openId;
                  const total = checks(p).length;
                  return (
                    <tr key={p.id} id={rowId(p.id)} onClick={() => setOpenId(on ? null : p.id)} aria-selected={on}
                      className={`cursor-pointer text-slate-700 ${on ? 'bg-teal-50/70' : 'hover:bg-slate-50'}`}>
                      <td className={td}>
                        <div className="flex items-center gap-2.5">
                          <span className="grid place-items-center w-8 h-8 rounded-lg bg-slate-100 text-slate-500 shrink-0"><AdminIcon name="page" className="w-4 h-4" /></span>
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900">{p.label}</div>
                            {!cols.url && <div className="text-[11px] text-slate-500">{p.url}</div>}
                          </div>
                        </div>
                      </td>
                      {cols.url && <td className={`${td} text-slate-500`}>{p.url}</td>}
                      {cols.words && <td className={`${td} text-right tabular-nums`}>{p.words ? nf(p.words) : <span className="text-slate-300">—</span>}</td>}
                      {cols.seo && (
                        <td className={td}>
                          {p.score === total ? <Pill tone="green">All set</Pill> : <Pill tone="amber">{total - p.score} to fix</Pill>}
                        </td>
                      )}
                      <td className={`${td} text-[12px] text-slate-500`}>{p.updated_at ? timeAgo(p.updated_at.replace(' ', 'T')) || p.updated_at : <span className="text-slate-400">Never edited</span>}</td>
                      <td className={`${td} text-right`}>
                        <a href={`/admin/pages/${p.slug}/edit`} onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center h-7 rounded-md border border-slate-200 bg-white px-2.5 text-[12px] text-slate-700 hover:border-slate-300 hover:bg-slate-50">Edit</a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {open && (
          <PagePanel page={open} position={`${index + 1} of ${rows.length}`} onClose={close}
            onPrev={index > 0 ? () => setOpenId(rows[index - 1].id) : null}
            onNext={index < rows.length - 1 ? () => setOpenId(rows[index + 1].id) : null} />
        )}
      </div>
    </div>
  );
}

function PagePanel({ page: p, position, onClose, onPrev, onNext }) {
  const list = checks(p);
  const ok = list.filter(([, v]) => v).length;
  const edit = `/admin/pages/${p.slug}/edit`;
  return (
    <SidePanel label={`Page: ${p.label}`} position={position} onClose={onClose} onPrev={onPrev} onNext={onNext}
      footer={(
        <div className="flex gap-2">
          <a href={edit} className="flex-1 inline-flex items-center justify-center h-9 rounded-lg bg-teal-700 text-[13px] font-medium text-white hover:bg-teal-800">Edit content</a>
          <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-slate-200 px-3 text-[13px] text-slate-700 hover:bg-slate-50"><AdminIcon name="external" className="w-4 h-4 text-slate-400" /> View live</a>
        </div>
      )}>
      <div className="px-5 pt-4 pb-3">
        <h3 className="text-[17px] font-semibold text-slate-900 leading-snug">{p.label}</h3>
        <p className="text-[12px] text-slate-500 mt-0.5">{p.url}</p>
      </div>

      <div className="grid grid-cols-2 gap-2 px-5 pb-4">
        <Stat label="Words" value={nf(p.words)} />
        <Stat label="Last updated" value={p.updated_at ? (timeAgo(p.updated_at.replace(' ', 'T')) || p.updated_at.slice(0, 10)) : 'Never'} />
      </div>

      <PanelSection title="SEO checks" aside={<span className="text-[12px] tabular-nums text-slate-500">{ok}/{list.length}</span>}>
        <SeoChecklist items={list} />
      </PanelSection>

      <PanelSection title="Search preview">
        <div className="rounded-lg border border-slate-200 p-3">
          <div className="text-[14px] text-blue-700 leading-snug line-clamp-1">{p.meta_title || p.page_title || p.label}</div>
          <div className="text-[12px] text-emerald-700 truncate">allflats.in{p.url}</div>
          <div className="text-[12px] text-slate-600 mt-0.5 line-clamp-2">{p.meta_description || <span className="text-slate-400">No meta description: Google will pick text from the page.</span>}</div>
        </div>
      </PanelSection>

      <PanelSection title="Content preview">
        {p.preview ? (
          <>
            {p.page_title && <div className="text-[14px] font-semibold text-slate-900 mb-1">{p.page_title}</div>}
            <p className="text-[13px] leading-relaxed text-slate-600 line-clamp-[8]">{p.preview}{p.preview.length >= 420 ? '…' : ''}</p>
          </>
        ) : <p className="text-[12px] text-slate-500">No content yet. <a href={edit} className="text-teal-700 hover:underline">Write it</a></p>}
      </PanelSection>
    </SidePanel>
  );
}
