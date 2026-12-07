// Listing status pill, used by the Properties sheet and its side panel.
export const STATUS = {
  active: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  pending: { label: 'Pending', cls: 'bg-amber-50 text-amber-800 ring-amber-600/20' },
  sold: { label: 'Sold', cls: 'bg-slate-100 text-slate-600 ring-slate-500/20' },
  rented: { label: 'Rented', cls: 'bg-blue-50 text-blue-700 ring-blue-600/20' },
  inactive: { label: 'Inactive', cls: 'bg-rose-50 text-rose-700 ring-rose-600/20' },
};

export default function StatusPill({ status }) {
  const s = STATUS[status] || { label: status || '—', cls: 'bg-slate-100 text-slate-600 ring-slate-500/20' };
  return <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset whitespace-nowrap ${s.cls}`}>{s.label}</span>;
}
