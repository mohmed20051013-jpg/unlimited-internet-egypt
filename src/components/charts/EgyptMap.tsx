"use client";

import { useMemo } from "react";
import { EGYPT_MAP, EGYPT_MAP_HEIGHT, EGYPT_MAP_WIDTH } from "@/lib/geo/egypt-map";
import type { Slice } from "@/lib/analytics/compute";
import { fmtNum } from "./Charts";

const NO_DATA = "rgba(167,185,204,0.10)";

/**
 * Real outline map of Egypt's 27 governorates (see src/lib/geo/egypt-map.ts for the source).
 * Click or press Enter on a governorate to open its numbers. Keyboard reachable, and a
 * hidden table carries the same numbers for screen readers.
 */
export function EgyptMap({
  data,
  selected,
  onSelect,
  className = ""
}: {
  data: Slice[];
  selected: string | null;
  onSelect: (slug: string | null) => void;
  className?: string;
}) {
  const counts = useMemo(() => new Map(data.map((d) => [d.key, d.count])), [data]);
  const max = useMemo(() => Math.max(1, ...data.map((d) => d.count)), [data]);

  const fill = (n: number) => {
    if (n <= 0) return NO_DATA;
    const t = Math.min(1, Math.log1p(n) / Math.log1p(max)); // log scale: one big governorate must not flatten the rest
    const alpha = 0.22 + 0.78 * t;
    return `rgba(20, 184, 166, ${alpha.toFixed(3)})`;
  };

  return (
    <div className={className}>
      <svg
        viewBox={`0 0 ${EGYPT_MAP_WIDTH} ${EGYPT_MAP_HEIGHT}`}
        className="h-auto w-full"
        role="group"
        aria-label="خريطة المحافظات: اضغط على محافظة لعرض أرقامها"
      >
        <g>
          {EGYPT_MAP.map((g) => {
            const n = counts.get(g.slug) ?? 0;
            const on = selected === g.slug;
            const label = `${g.nameAr}: ${n === 0 ? "لا توجد بيانات" : `${fmtNum(n)} مشاركة`}`;
            return (
              <path
                key={g.slug}
                d={g.d}
                fill={fill(n)}
                stroke={on ? "#5EEAD4" : "rgba(5,11,20,0.85)"}
                strokeWidth={on ? 2.5 : 0.9}
                className="cursor-pointer outline-none transition-[fill,stroke] hover:brightness-125 focus-visible:stroke-teal-300 focus-visible:[stroke-width:3]"
                tabIndex={0}
                role="button"
                aria-pressed={on}
                aria-label={label}
                onClick={() => onSelect(on ? null : g.slug)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(on ? null : g.slug);
                  }
                  if (e.key === "Escape") onSelect(null);
                }}
              >
                <title>{label}</title>
              </path>
            );
          })}
        </g>
        <g aria-hidden="true" pointerEvents="none">
          {EGYPT_MAP.filter((g) => g.area >= 1900).map((g) => (
            <text
              key={g.slug}
              x={g.cx}
              y={g.cy}
              textAnchor="middle"
              dominantBaseline="middle"
              className="map-label fill-ink"
              style={{ fontSize: 12, fontWeight: 600, paintOrder: "stroke", stroke: "rgba(5,11,20,0.85)", strokeWidth: 3.2, strokeLinejoin: "round" }}
            >
              {g.nameAr}
            </text>
          ))}
        </g>
      </svg>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-ink-faint">
        <span className="font-medium text-ink-muted">عدد المشاركات</span>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: NO_DATA }} /> لا توجد بيانات</span>
        {[0.3, 0.55, 0.8, 1].map((t) => (
          <span key={t} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ background: `rgba(20,184,166,${(0.22 + 0.78 * t).toFixed(2)})` }} />
            {t === 1 ? "الأعلى" : ""}
          </span>
        ))}
        <span>تدرّج لوغاريتمي حتى لا يطغى رقم واحد على بقية المحافظات. أسماء المحافظات الصغيرة تظهر عند تحديدها أو في الجدول.</span>
      </div>

      <details className="mt-3 text-[13px]">
        <summary className="cursor-pointer text-teal-300">عرض الأرقام كجدول</summary>
        <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-subtle">
          <table className="w-full text-[13px]">
            <caption className="sr-only">المشاركات المحتسبة لكل محافظة</caption>
            <thead className="sticky top-0 bg-navy-850">
              <tr>
                <th scope="col" className="px-3 py-2 text-start font-medium text-ink-faint">المحافظة</th>
                <th scope="col" className="px-3 py-2 text-start font-medium text-ink-faint">المشاركات</th>
              </tr>
            </thead>
            <tbody>
              {[...EGYPT_MAP]
                .map((g) => ({ ...g, n: counts.get(g.slug) ?? 0 }))
                .sort((a, b) => b.n - a.n || a.nameAr.localeCompare(b.nameAr, "ar"))
                .map((g) => (
                  <tr key={g.slug} className="border-t border-subtle/60">
                    <td className="px-3 py-1.5 text-ink">{g.nameAr}</td>
                    <td className="tnum px-3 py-1.5 text-ink-muted">{g.n === 0 ? "لا توجد بيانات" : fmtNum(g.n)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
