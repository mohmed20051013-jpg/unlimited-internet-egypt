import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { requireAdminPage } from "@/lib/auth/admin-session";
import { getActivity, getStats } from "@/lib/services/stats";
import { STATUS_LABELS, type StatusKey } from "@/lib/constants";
import { ColumnChart } from "@/components/charts/Charts";

export const dynamic = "force-dynamic";

const fmt = (n: number) => new Intl.NumberFormat("en-US").format(n);
const fmtDate = (d: Date) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Cairo" }).format(d);

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  await requireAdminPage("analytics:read");

  const [byStatus, stats, activity, events] = await Promise.all([
    prisma.vote.groupBy({ by: ["status"], _count: { _all: true } }),
    getStats("all"),
    getActivity(),
    prisma.securityEvent.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { id: true, type: true, severity: true, createdAt: true } })
  ]);
  const counts = Object.fromEntries(byStatus.map((s) => [s.status, s._count._all])) as Record<StatusKey, number>;
  const daily = activity.daily.map((d) => ({ key: d.day, count: d.count, pct: null }));

  const kpis: { label: string; value: string; note?: string }[] = [
    { label: "إجمالي الصفوف المسجّلة", value: fmt(stats.totals.all), note: "كل ما وصل، بما فيه المستبعد" },
    { label: "المشاركات المحتسبة", value: fmt(stats.totals.counted), note: "ما يظهر في الأرقام العامة" },
    { label: "موثّقة عبر تيليجرام", value: fmt(stats.totals.telegramVerified), note: "من المشاركات المحتسبة" },
    { label: "غير موثّقة (بدون تيليجرام)", value: fmt(stats.totals.telegramUnverified), note: "من المشاركات المحتسبة" },
    { label: "قيد المراجعة", value: fmt(stats.totals.underReview), note: "مستبعدة من الأرقام" },
    { label: "مرفوضة", value: fmt(stats.totals.rejected), note: "مستبعدة من الأرقام" }
  ];

  return (
    <div className="space-y-6">
      {denied && <div role="alert" className="rounded-xl border border-danger-border bg-danger-bg px-4 py-3 text-[13px] text-danger">لا تملك صلاحية الوصول إلى تلك الصفحة.</div>}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">نظرة عامة</h1>
          <p className="mt-1 text-[13px] text-ink-muted">كل الأرقام تُحسب من قاعدة البيانات مباشرة، ولا توجد واجهة لتعديلها يدوياً.</p>
        </div>
        <Link href="/admin/participations?status=UNDER_REVIEW" className="btn-secondary btn-sm">
          مراجعة المشاركات ({fmt(counts.UNDER_REVIEW ?? 0)})
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.label} className="kpi">
            <p className="kpi-label">{k.label}</p>
            <p className="kpi-value">{k.value}</p>
            {k.note && <p className="kpi-note">{k.note}</p>}
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card card-pad">
          <h2 className="text-sm font-semibold text-ink">النشاط</h2>
          <p className="mt-1 text-[11px] text-ink-faint">المشاركات المحتسبة فقط.</p>
          <div className="mt-4 grid grid-cols-3 gap-3">
            {[
              ["آخر 24 ساعة", activity.last24h],
              ["آخر 7 أيام", activity.last7d],
              ["آخر 30 يوماً", activity.last30d]
            ].map(([label, n]) => (
              <div key={String(label)} className="rounded-xl border border-subtle bg-navy-900/40 px-3 py-2">
                <p className="text-[11px] text-ink-faint">{label}</p>
                <p className="tnum font-display text-xl font-bold text-ink">{fmt(Number(n))}</p>
              </div>
            ))}
          </div>
          <div className="mt-5">
            <p className="mb-2 text-[11px] text-ink-faint">آخر 14 يوماً</p>
            <ColumnChart data={daily} label={(k) => k.slice(5).replace("-", "/")} />
          </div>
        </section>

        <div className="space-y-4">
          <section className="card card-pad">
            <h2 className="text-sm font-semibold text-ink">أجهزة مميزة</h2>
            <p className="tnum mt-2 font-display text-2xl font-bold text-ink">{fmt(activity.distinctDevices)}</p>
            <p className="mt-1 text-[11px] leading-5 text-ink-faint">
              عدد معرّفات المتصفحات المستعارة التي لها مشاركة محتسبة. هذا <b>ليس</b> عدد أشخاص: من يمسح ملفات تعريف الارتباط يظهر كجهاز جديد.
            </p>
          </section>

          <section className="card card-pad">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">أحداث أمنية حديثة</h2>
              <Link href="/admin/security" className="btn-link text-[12px]">الكل</Link>
            </div>
            {events.length === 0 ? (
              <p className="mt-3 text-[12px] text-ink-faint">لا أحداث مسجّلة.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-[12px]">
                {events.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2">
                    <span className={e.severity === "CRITICAL" ? "text-danger" : e.severity === "WARN" ? "text-warn" : "text-ink-muted"} dir="ltr">{e.type}</span>
                    <span className="text-ink-faint" dir="ltr">{fmtDate(e.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(STATUS_LABELS) as StatusKey[]).map((k) => (
          <Link key={k} href={`/admin/participations?status=${k}`} className="card card-pad transition-colors hover:border-strong">
            <p className="text-[12px] text-ink-muted">{STATUS_LABELS[k]}</p>
            <p className="tnum font-display text-lg font-bold text-ink">{fmt(counts[k] ?? 0)}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
