import { prisma } from "@/lib/db/prisma";
import { requireAdminPage } from "@/lib/auth/admin-session";
import { OptionToggle } from "@/components/admin/AdminForms";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdminPage("settings:manage");
  const [govs, cats] = await Promise.all([
    prisma.governorate.findMany({ orderBy: { id: "asc" }, include: { _count: { select: { votes: true } } } }),
    prisma.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { votes: true } } } })
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">المحافظات والفئات</h1>
        <p className="mt-1 text-[13px] text-ink-muted">التعطيل يخفي الخيار من نموذج المشاركة فقط، ولا يغيّر أي مشاركة مسجّلة.</p>
      </div>

      {[
        { title: "المحافظات", type: "governorate" as const, rows: govs },
        { title: "الفئات", type: "category" as const, rows: cats }
      ].map((group) => (
        <section key={group.type}>
          <h2 className="mb-2 text-sm font-semibold text-ink">{group.title}</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {group.rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-navy-850/60 px-3 py-2">
                <span className={`min-w-0 truncate text-[13px] ${r.active ? "text-ink" : "text-ink-faint line-through"}`}>{r.nameAr}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="tnum text-[11px] text-ink-faint">{r._count.votes}</span>
                  <OptionToggle type={group.type} id={r.id} active={r.active} name={r.nameAr} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
