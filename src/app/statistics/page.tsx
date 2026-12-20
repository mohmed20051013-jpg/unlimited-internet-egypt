import type { Metadata } from "next";
import { StatsDashboard } from "@/components/charts/StatsDashboard";
import { isTabId, type TabId } from "@/lib/stats-tabs";
import { getStats } from "@/lib/services/stats";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "الإحصائيات المباشرة", description: "أرقام المشاركات المحتسبة في استطلاع «إنترنت غير محدود في مصر»: الفئات، المشكلات، الموقف، والتوزيع على المحافظات الـ27.", path: "/statistics" });export const dynamic = "force-dynamic";

export default async function StatisticsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const initialTab: TabId = isTabId(sp.tab) ? sp.tab : "overview";
  const initial = await getStats("all");

  return (
    <section className="container-page py-8 sm:py-12">
      <div className="max-w-3xl">
        <p className="eyebrow">الأرقام</p>
        <h1 className="h1 mt-2 !text-[1.6rem] sm:!text-3xl">إحصائيات المشاركين</h1>
        <p className="mt-3 text-[15px] leading-7 text-ink-muted">
          كل رقم هنا محسوب مباشرة من المشاركات المسجلة، ويتحدث تلقائياً. لا أرقام تقديرية ولا تقديرات مخفية.
        </p>
      </div>

      <aside role="note" aria-label="تنبيه عن طبيعة الأرقام" className="mt-5 flex gap-3 rounded-xl border border-warn-border bg-warn-bg px-4 py-3 text-[13px] leading-6 text-warn">
        <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
        <p>
          <strong className="font-semibold">هذه ليست نتيجة استطلاع رأي علمي.</strong> هي سجل لما قاله من زاروا الموقع واختاروا المشاركة،
          فهي عيّنة من المشاركين وليست عيّنة عشوائية تمثّل كل مستخدمي الإنترنت في مصر.
        </p>
      </aside>

      <div className="mt-6">
        <StatsDashboard initial={initial} initialTab={initialTab} />
      </div>
    </section>
  );
}
