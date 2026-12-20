import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { requireAdminPage } from "@/lib/auth/admin-session";
import { EmptyState } from "@/components/ui/Feedback";

export const dynamic = "force-dynamic";
const PAGE = 50;

const fmt = (d: Date) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "medium", timeZone: "Africa/Cairo" }).format(d);

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; admin?: string; page?: string }> }) {
  await requireAdminPage("audit:read");
  const sp = await searchParams;
  const page = Math.max(1, Math.min(10_000, Number(sp.page) || 1));

  const where: Prisma.AuditLogWhereInput = {};
  if (sp.action) where.action = { contains: sp.action.slice(0, 60), mode: "insensitive" };
  if (sp.admin) where.admin = { email: { contains: sp.admin.slice(0, 80), mode: "insensitive" } };

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { id: "desc" }, skip: (page - 1) * PAGE, take: PAGE, include: { admin: { select: { email: true } } } }),
    prisma.auditLog.count({ where })
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">سجل التدقيق</h1>
          <p className="mt-1 text-[13px] text-ink-muted">السجل للإضافة فقط؛ محرك قاعدة البيانات يمنع تعديله أو حذفه. {total.toLocaleString("en-US")} صف.</p>
        </div>
        <form method="get" className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="action" className="mb-1 block text-[11px] text-ink-faint">الإجراء</label>
            <input id="action" name="action" defaultValue={sp.action} placeholder="login, export…" className="field !min-h-9 !w-40 !py-1 text-[13px]" dir="ltr" />
          </div>
          <div>
            <label htmlFor="admin" className="mb-1 block text-[11px] text-ink-faint">المشرف</label>
            <input id="admin" name="admin" defaultValue={sp.admin} placeholder="email" className="field !min-h-9 !w-44 !py-1 text-[13px]" dir="ltr" />
          </div>
          <button className="btn-secondary btn-sm">تصفية</button>
        </form>
      </div>

      {logs.length === 0 ? (
        <EmptyState title="لا سجلات مطابقة" />
      ) : (
        <div className="table-wrap">
          <table className="data-table min-w-[820px]">
            <caption className="sr-only">سجل إجراءات المشرفين</caption>
            <thead>
              <tr>
                <th scope="col">الوقت</th>
                <th scope="col">المشرف</th>
                <th scope="col">الإجراء</th>
                <th scope="col">الهدف</th>
                <th scope="col">تفاصيل</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap text-[12px] text-ink-faint">{fmt(l.createdAt)}</td>
                  <td dir="ltr" className="text-[12px] text-ink-muted">{l.admin?.email ?? "—"}</td>
                  <td dir="ltr" className="text-[12px] text-ink">{l.action}</td>
                  <td dir="ltr" className="text-[11px] text-ink-faint">{l.targetType ? `${l.targetType}:${l.targetId ?? ""}` : "—"}</td>
                  <td dir="ltr" className="max-w-[280px] truncate text-[11px] text-ink-faint" title={l.meta ? JSON.stringify(l.meta) : undefined}>
                    {l.meta ? JSON.stringify(l.meta) : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <nav className="flex items-center justify-center gap-2" aria-label="التنقل بين الصفحات">
        {page > 1 && <Link className="btn-secondary btn-sm" href={`?${new URLSearchParams({ ...(sp.action ? { action: sp.action } : {}), ...(sp.admin ? { admin: sp.admin } : {}), page: String(page - 1) })}`}>السابق</Link>}
        <span className="text-[12px] text-ink-muted">{page} / {pages}</span>
        {page < pages && <Link className="btn-secondary btn-sm" href={`?${new URLSearchParams({ ...(sp.action ? { action: sp.action } : {}), ...(sp.admin ? { admin: sp.admin } : {}), page: String(page + 1) })}`}>التالي</Link>}
      </nav>
    </div>
  );
}
