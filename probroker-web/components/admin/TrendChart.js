// Grouped weekly column chart, two series on one count axis (no JS).
// series = [{ key, label, color, data: [{ week: 'YYYY-MM-DD', count }] }]; all data arrays share weeks.
// Each week's whole slot is the hover target; its tooltip lists both values.
// Colours (teal #0E8A74, amber #E0A030) pass the dataviz palette validator on white; the amber is
// below 3:1 contrast, so the legend carries totals and the tooltip carries exact values.
export const TREND_COLORS = { listings: '#0E8A74', inquiries: '#E0A030' };

const W = 640;
const H = 230;
const PAD = { top: 10, right: 6, bottom: 28, left: 36 };

function niceMax(n) {
  if (n <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(n));
  const step = [1, 2, 2.5, 3, 5, 10].find((s) => s * pow >= n / 4) * pow;
  return Math.ceil(n / step) * step;
}

const fmtWeek = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const nf = (n) => Number(n || 0).toLocaleString('en-IN');

// Column with 4px rounded top, flat on the baseline.
function barPath(x, top, w, base) {
  const h = base - top;
  if (h <= 0) return '';
  const r = Math.min(4, h, w / 2);
  return `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`;
}

export function TrendLegend({ series }) {
  return (
    <div className="flex items-start gap-6">
      {series.map((s) => (
        <div key={s.key}>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: s.color }} />
            {s.label}
          </div>
          <div className="mt-1 text-lg font-semibold text-slate-900 tabular-nums leading-none">
            {nf(s.data.reduce((t, d) => t + d.count, 0))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function TrendChart({ series = [] }) {
  const weeks = series[0]?.data || [];
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.data.map((d) => d.count))));
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const base = PAD.top + plotH;
  const slot = plotW / Math.max(1, weeks.length);
  const gap = 2; // surface gap between the two bars of a week
  const barW = Math.max(4, Math.min(16, (slot * 0.6 - gap) / series.length));
  const groupW = barW * series.length + gap * (series.length - 1);
  const y = (v) => base - (v / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => max * f);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img"
      aria-label={`${series.map((s) => s.label).join(' and ')} per week, last ${weeks.length} weeks`}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? '#CBD5E1' : '#F1F5F9'} />
          <text x={PAD.left - 10} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748B">{nf(Math.round(t))}</text>
        </g>
      ))}
      {weeks.map((w, i) => {
        const x0 = PAD.left + slot * i + (slot - groupW) / 2;
        return (
          <g key={w.week} className="group">
            <title>{`Week of ${fmtWeek(w.week)}\n${series.map((s) => `${s.label}: ${nf(s.data[i]?.count)}`).join('\n')}`}</title>
            <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={plotH} fill="transparent" className="group-hover:fill-slate-50" />
            {series.map((s, si) => {
              const d = barPath(x0 + si * (barW + gap), y(s.data[i]?.count || 0), barW, base);
              return d ? <path key={s.key} d={d} fill={s.color} /> : null;
            })}
            <text x={PAD.left + slot * i + slot / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748B">{fmtWeek(w.week)}</text>
          </g>
        );
      })}
    </svg>
  );
}
