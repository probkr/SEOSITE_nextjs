import AdminIcon from './AdminIcon';

// Quiet KPI tile: neutral icon, text inks only.
export default function StatCard({ icon, value, label, sub, href }) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <div className="text-[13px] text-slate-500">{label}</div>
        {icon && <span className="text-slate-400"><AdminIcon name={icon} className="w-[18px] h-[18px]" /></span>}
      </div>
      <div className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</div>
      {sub && <div className="mt-1.5 text-xs text-slate-500">{sub}</div>}
    </>
  );
  const cls = 'block bg-white rounded-xl border border-slate-200 p-4';
  return href ? <a href={href} className={`${cls} hover:border-slate-300`}>{body}</a> : <div className={cls}>{body}</div>;
}
