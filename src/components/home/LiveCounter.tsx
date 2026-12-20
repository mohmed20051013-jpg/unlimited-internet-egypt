"use client";
import { useEffect, useState } from "react";

type Totals = { counted: number; telegramVerified: number };

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);

/** Polls the cached /api/stats. Shows an honest zero state when no participation is counted yet. */
export function LiveCounter({ initial, last24h }: { initial: Totals; last24h: number }) {
  const [t, setT] = useState(initial);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch("/api/stats", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const d = (await res.json()) as { totals?: Totals };
        if (alive && d.totals) {
          setT({ counted: d.totals.counted, telegramVerified: d.totals.telegramVerified });
          setStale(false);
        }
      } catch {
        if (alive) setStale(true);
      }
    };
    const id = setInterval(tick, 15_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="inline-flex w-full max-w-md flex-wrap items-stretch gap-y-3 rounded-xl border border-subtle bg-navy-850/70 px-5 py-4 sm:flex-nowrap" aria-live="polite">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-ink-muted">المشاركات المحتسبة</p>
        <p className="tnum font-display text-3xl font-bold leading-tight text-ink">{fmt(t.counted)}</p>
      </div>
      <div className="min-w-0 flex-1 border-s border-subtle ps-4 sm:ps-5">
        <p className="text-xs text-ink-muted">موثّقة عبر تيليجرام</p>
        <p className="tnum font-display text-xl font-bold leading-tight text-teal-300">{fmt(t.telegramVerified)}</p>
      </div>
      <p className="w-full basis-full text-[13px] text-ink-faint sm:w-auto sm:basis-auto sm:self-end">
        {stale ? "تعذر تحديث الأرقام الآن" : t.counted === 0 ? "بدأ جمع المشاركات حديثاً" : `آخر 24 ساعة: ${fmt(last24h)}`}
      </p>
    </div>
  );
}
