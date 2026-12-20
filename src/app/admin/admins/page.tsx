import { prisma } from "@/lib/db/prisma";
import { requireAdminPage } from "@/lib/auth/admin-session";
import { AdminRowActions, AddAdminButton } from "@/components/admin/Admins";
import { ADMIN_ROLES } from "@/lib/constants";
import { Badge } from "@/components/ui/Feedback";

export const dynamic = "force-dynamic";

const fmt = (d: Date | null) => (d ? new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Cairo" }).format(d) : "—");

export default async function AdminsPage() {
  const me = await requireAdminPage("admins:manage");
  const admins = await prisma.adminUser.findMany({
    include: { role: true, _count: { select: { sessions: true } } },
    orderBy: { createdAt: "asc" }
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">المشرفون</h1>
          <p className="mt-1 text-[13px] text-ink-muted">كل حساب محمي بمصادقة ثنائية إلزامية. طبّق أقل صلاحية ممكنة.</p>
        </div>
        <AddAdminButton />
      </div>

      <div className="table-wrap">
        <table className="data-table min-w-[860px]">
          <caption className="sr-only">حسابات المشرفين</caption>
          <thead>
            <tr>
              <th scope="col">البريد</th>
              <th scope="col">الدور والصلاحيات</th>
              <th scope="col">الحالة</th>
              <th scope="col">آخر دخول</th>
              <th scope="col">جلسات</th>
              <th scope="col">محاولات فاشلة</th>
              <th scope="col"><span className="sr-only">إجراءات</span></th>
            </tr>
          </thead>
          <tbody>
            {admins.map((a) => (
              <tr key={a.id}>
                <td dir="ltr" className="text-ink">{a.email}</td>
                <td>
                  <span className="text-[13px] text-ink">{a.role.nameAr}</span>
                  <p className="text-[11px] text-ink-faint">
                    {ADMIN_ROLES.find((r) => r.key === a.role.key)?.nameAr === a.role.nameAr ? a.role.key : ""}
                  </p>
                </td>
                <td>{a.active ? <Badge tone="success">نشط</Badge> : <Badge tone="danger">معطّل</Badge>}</td>
                <td className="whitespace-nowrap text-[12px] text-ink-muted">{fmt(a.lastLoginAt)}</td>
                <td className="tnum text-[12px] text-ink-muted">{a._count.sessions}</td>
                <td className={`tnum text-[12px] ${a.failedLogins > 0 ? "text-warn" : "text-ink-faint"}`}>{a.failedLogins}</td>
                <td>
                  <AdminRowActions admin={{ id: a.id, email: a.email, role: a.role.key, active: a.active }} self={a.id === me.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[11px] leading-5 text-ink-faint">
        لا يمكن تعديل حسابك بنفسك، ولا إزالة آخر مدير عام. تغيير الدور أو التعطيل ينهي جلسات المشرف فوراً.
      </p>
    </div>
  );
}
