import type { Slice } from "@/lib/analytics/compute";

const fmt = (n: number | null, digits = 0) =>
  n === null ? "—" : new Intl.NumberFormat("en-US", { maximumFractionDigits: digits }).format(n);

export const fmtNum = fmt;

/** Horizontal bar list. One colour, length encodes the value, value and share are written out. */
export function BarList({ data, label, limit, emptyText = "لا توجد بيانات بعد" }: { data: Slice[]; label: (k: string) => string; limit?: number; emptyText?: string }) {
  const rows = [...data].sort((a, b) => b.count - a.count);
  const shown = limit ? rows.slice(0, limit) : rows;
  const max = Math.max(1, ...shown.map((r) => r.count));
  const total = data.reduce((s, r) => s + r.count, 0);
  if (total === 0) return <p className="py-8 text-center text-[13px] text-ink-faint">{emptyText}</p>;
  return (
    <ul className="space-y-3.5">
      {shown.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0 leading-6 text-ink" title={label(r.key)}>{label(r.key)}</span>
            <span className="tnum shrink-0 text-ink-muted">
              {fmt(r.count)}
              <span className="mx-1 text-ink-faint">·</span>
              {r.pct === null ? "—" : `${fmt(r.pct, 1)}%`}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.06]" aria-hidden="true">
            <div className="h-full rounded-full bg-teal-500/80" style={{ width: `${Math.max(2, (r.count / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Donut built from stroke arcs. No charting library, so it stays small and fully RTL-aware. */
export function Donut({ data, label, colors }: { data: Slice[]; label: (k: string) => string; colors: string[] }) {
  const total = data.reduce((s, r) => s + r.count, 0);
  const rows = data.filter((d) => d.count > 0);
  if (total === 0) return <p className="py-8 text-center text-[13px] text-ink-faint">لا توجد بيانات بعد</p>;
  const R = 56;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg viewBox="0 0 160 160" className="h-40 w-40 shrink-0" role="img" aria-label={rows.map((r) => `${label(r.key)}: ${r.count} (${r.pct ?? 0}%)`).join("، ")}>
        <circle cx="80" cy="80" r={R} fill="none" stroke="rgba(167,185,204,0.10)" strokeWidth="18" />
        {rows.map((r, i) => {
          const len = (r.count / total) * C;
          const el = (
            <circle
              key={r.key}
              cx="80"
              cy="80"
              r={R}
              fill="none"
              stroke={colors[i % colors.length]}
              strokeWidth="18"
              strokeDasharray={`${len} ${C - len}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 80 80)"
              strokeLinecap="butt"
            />
          );
          offset += len;
          return el;
        })}
        <text x="80" y="76" textAnchor="middle" className="fill-ink" style={{ fontSize: 20, fontWeight: 700 }}>
          {fmt(total)}
        </text>
        <text x="80" y="96" textAnchor="middle" className="fill-ink-faint" style={{ fontSize: 10 }}>
          مشاركة
        </text>
      </svg>
      <ul className="w-full min-w-0 space-y-2 text-[13px]">
        {rows.map((r, i) => (
          <li key={r.key} className="flex items-center gap-2">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colors[i % colors.length] }} />
            <span className="min-w-0 flex-1 truncate text-ink-muted">{label(r.key)}</span>
            <span className="tnum shrink-0 text-ink">{fmt(r.count)}</span>
            <span className="tnum w-12 shrink-0 text-end text-ink-faint">{r.pct === null ? "—" : `${fmt(r.pct, 1)}%`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Vertical bars with a readable baseline; labels wrap under each bar. */
export function ColumnChart({ data, label }: { data: Slice[]; label: (k: string) => string }) {
  const total = data.reduce((s, r) => s + r.count, 0);
  if (total === 0) return <p className="py-8 text-center text-[13px] text-ink-faint">لا توجد بيانات بعد</p>;
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div>
      <div className="flex h-40 min-w-0 items-end justify-between gap-1.5 sm:gap-3" role="img" aria-label={data.map((d) => `${label(d.key)}: ${d.count}`).join("، ")}>
        {data.map((d) => (
          <div key={d.key} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
            <span className="tnum text-[11px] font-semibold text-ink">{fmt(d.count)}</span>
            <div
              className="w-full rounded-t-md bg-teal-500/75 transition-[height] duration-300"
              style={{ height: `${Math.max(3, (d.count / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between gap-2 border-t border-subtle pt-2 sm:gap-3">
        {data.map((d, i) => {
          // With many columns the dates collide; show every nth label (plus the last) so nothing overlaps.
          const step = Math.ceil(data.length / 6);
          const show = i % step === 0 || i === data.length - 1;
          return (
            <div key={d.key} className="min-w-0 flex-1 overflow-hidden text-center text-[10px] leading-4 text-ink-muted">
              {show ? <span className="inline-block whitespace-nowrap">{label(d.key)}</span> : <span aria-hidden="true">·</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
