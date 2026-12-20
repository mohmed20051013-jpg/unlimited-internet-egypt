import { prisma } from "@/lib/db/prisma";
import { can } from "@/lib/auth/permissions";
import { requireAdminPage } from "@/lib/auth/admin-session";
import { getFlags } from "@/lib/cache/flags";
import { EmergencyPanel } from "@/components/admin/AdminForms";
import { Badge, EmptyState } from "@/components/ui/Feedback";

export const dynamic = "force-dynamic";

const fmt = (d: Date) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Cairo" }).format(d);

export default async function SecurityPage() {
  const admin = await requireAdminPage("security:read");
  const [flags, events, grouped] = await Promise.all([
    getFlags(),
    prisma.securityEvent.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.securityEvent.groupBy({
      by: ["type", "severity"],
      where: { createdAt: { gte: new Date(Date.now() - 24 * 3600_000) } },
      _count: { _all: true }
    })
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">الأمان والطوارئ</h1>
        <p className="mt-1 text-[13px] text-ink-muted">كل إجراء هنا يحتاج رمز مصادقة ثنائية حديثاً، ويُسجَّل باسمك.</p>
      </div>

      {can(admin.role, "emergency:toggle") ? (
        <EmergencyPanel flags={flags} />
      ) : (
        <EmptyState title="أدوات الطوارئ غير متاحة لدورك" body="متاحة للمدير العام ومسؤول الأمن فقط." />
      )}

      <section>
        <h2 className="mb-2 text-sm font-semibold text-ink">أحداث آخر 24 ساعة حسب النوع</h2>
        {grouped.length === 0 ? (
          <p className="text-[13px] text-ink-faint">لا أحداث.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {grouped.map((g) => (
              <li key={`${g.type}-${g.severity}`} className="flex items-center gap-2 rounded-lg border border-subtle bg-navy-900/40 px-3 py-1.5 text-[12px]">
                <span dir="ltr" className="text-ink-muted">{g.type}</span>
                <Badge tone={g.severity === "CRITICAL" ? "danger" : g.severity === "WARN" ? "warn" : "neutral"}>{g._count._all}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold text-ink">آخر 100 حدث</h2>
        {events.length === 0 ? (
          <EmptyState title="لا أحداث أمنية مسجّلة" />
        ) : (
          <div className="table-wrap">
            <table className="data-table min-w-[720px]">
              <caption className="sr-only">سجل الأحداث الأمنية</caption>
              <thead>
                <tr>
                  <th scope="col">الوقت</th>
                  <th scope="col">النوع</th>
                  <th scope="col">الخطورة</th>
                  <th scope="col">المسار</th>
                  <th scope="col">معرّف IP مستعار</th>
                </tr>
              </thead>
              <tbody>
                {events.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap text-[12px] text-ink-faint">{fmt(e.createdAt)}</td>
                    <td dir="ltr" className="text-[12px] text-ink">{e.type}</td>
                    <td>
                      <Badge tone={e.severity === "CRITICAL" ? "danger" : e.severity === "WARN" ? "warn" : "neutral"}>{e.severity}</Badge>
                    </td>
                    <td dir="ltr" className="text-[11px] text-ink-faint">{e.path ?? "—"}</td>
                    <td dir="ltr" className="text-[11px] text-ink-faint">{e.ipHash?.slice(0, 10) ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
