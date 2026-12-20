import type { Metadata } from "next";
import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { COUNTED_STATUSES } from "@/lib/constants";
import { EmptyState } from "@/components/ui/Feedback";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "معرض المشاركين", description: "بطاقات المشاركين في استطلاع «إنترنت غير محدود في مصر» الذين اختاروا عرض أسمائهم.", path: "/participants" });export const dynamic = "force-dynamic";
const PAGE = 48;

export default async function Participants({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const sp = await searchParams;
  const page = Math.max(1, Math.min(10_000, Number(sp.page) || 1));
  const where = { showNameInGallery: true, displayName: { not: null }, status: { in: COUNTED_STATUSES } } as const;
  const [rows, total] = await Promise.all([
    prisma.vote.findMany({
      where,
      orderBy: { serial: "desc" },
      skip: (page - 1) * PAGE,
      take: PAGE,
      select: { serial: true, displayName: true, governorate: { select: { nameAr: true } } }
    }),
    prisma.vote.count({ where })
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <section className="container-page py-8 sm:py-12">
      <div className="max-w-2xl">
        <p className="eyebrow">المشاركون</p>
        <h1 className="h1 mt-2 !text-[1.6rem] sm:!text-3xl">معرض المشاركين</h1>
        <p className="mt-3 text-[15px] leading-7 text-ink-muted">
          يظهر هنا فقط من وافق صراحةً على عرض اسمه. من لم يوافق لا يظهر اسمه حتى لو أدخله.
        </p>
      </div>

      <div className="mt-6">
        {rows.length === 0 ? (
          <EmptyState title="لا توجد أسماء معروضة بعد" body="سيظهر هنا من يختار عرض اسمه بعد المشاركة." action={<Link href="/vote" className="btn-primary btn-sm mt-2">شارك</Link>} />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {rows.map((r) => (
              <li key={r.serial} className="card card-pad">
                <p className="truncate text-sm font-semibold text-ink">{r.displayName}</p>
                <p className="mt-1 text-[12px] text-ink-muted">
                  {r.governorate.nameAr} · <span className="tnum" dir="ltr">#{r.serial}</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label="التنقل بين الصفحات">
          {page > 1 && <Link className="btn-secondary btn-sm" href={`/participants?page=${page - 1}`}>السابق</Link>}
          <span className="text-[12px] text-ink-muted">{page} / {pages}</span>
          {page < pages && <Link className="btn-secondary btn-sm" href={`/participants?page=${page + 1}`}>التالي</Link>}
        </nav>
      )}
    </section>
  );
}
