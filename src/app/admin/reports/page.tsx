import { requireAdminPage } from "@/lib/auth/admin-session";
import { getStats } from "@/lib/services/stats";
import { CATEGORIES, GOVERNORATES, PROBLEM_LABELS, RENEWAL_LABELS, STANCE_LABELS, type ProblemKey, type RenewalKey, type StanceKey } from "@/lib/constants";
import { ExportButtons } from "@/components/admin/AdminForms";

export const dynamic = "force-dynamic";

const n = (v: number | null) => (v === null ? "—" : new Intl.NumberFormat("en-US").format(v));

export default async function ReportsPage() {
  await requireAdminPage("export:read");
  const s = await getStats("all");
  const updated = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(s.updatedAt));

  const table = (title: string, data: { key: string; count: number; pct: number | null }[], label: (k: string) => string) => (
    <section className="break-inside-avoid">
      <h2 className="mb-2 text-sm font-semibold text-ink">{title}</h2>
      <table className="w-full text-[13px]">
        <thead>
          <tr className="border-b border-subtle text-start text-[11px] text-ink-faint">
            <th scope="col" className="py-1.5 text-start font-medium">البند</th>
            <th scope="col" className="py-1.5 text-start font-medium">العدد</th>
            <th scope="col" className="py-1.5 text-start font-medium">النسبة</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key} className="border-b border-subtle/60">
              <td className="py-1.5 text-ink">{label(d.key)}</td>
              <td className="tnum py-1.5 text-ink-muted">{n(d.count)}</td>
              <td className="tnum py-1.5 text-ink-muted">{d.pct === null ? "—" : `${d.pct}%`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">التقارير</h1>
        <p className="mt-1 text-[13px] text-ink-muted">التصدير يتطلب رمز مصادقة ثنائية ويُسجَّل في سجل التدقيق.</p>
        <div className="mt-3"><ExportButtons /></div>
      </div>

      <header className="hidden print:block">
        <h1 className="text-lg font-bold">تقرير استطلاع «إنترنت غير محدود في مصر»</h1>
        <p className="text-[13px]">آخر تحديث للأرقام: {updated}</p>
      </header>

      <section className="card card-pad">
        <h2 className="text-sm font-semibold text-ink">ملخص الحالات</h2>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
          {[
            ["إجمالي الصفوف", s.totals.all],
            ["المحتسبة", s.totals.counted],
            ["موثقة بالهاتف", s.totals.verified],
            ["قيد المراجعة", s.totals.underReview],
            ["اجتازت التحقق الآلي", s.totals.autoVerified],
            ["مرفوضة", s.totals.rejected],
            ["مستلمة (بانتظار الفحص)", s.totals.received]
          ].map(([label, value]) => (
            <div key={String(label)}>
              <dt className="text-ink-faint">{label}</dt>
              <dd className="tnum font-semibold text-ink">{n(Number(value))}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[11px] leading-5 text-ink-faint">
          النسب أدناه محسوبة من {n(s.sampleSize)} مشاركة محتسبة. الصفوف قيد المراجعة والمرفوضة مستبعدة.
          الأرقام وصف لمن شاركوا، وليست عيّنة تمثيلية.
        </p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        {table("الفئات", s.byCategory, (k) => CATEGORIES.find((c) => c.slug === k)?.nameAr ?? k)}
        {table("المشاكل والآراء", s.byProblem, (k) => PROBLEM_LABELS[k as ProblemKey])}
        {table("الموقف", s.byStance, (k) => STANCE_LABELS[k as StanceKey])}
        {table("مرات التجديد", s.byRenewals, (k) => RENEWAL_LABELS[k as RenewalKey])}
        {table("المحافظات", s.byGovernorate, (k) => GOVERNORATES.find((g) => g.slug === k)?.nameAr ?? k)}
      </div>
    </div>
  );
}
