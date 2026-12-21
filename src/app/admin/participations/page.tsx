import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { can } from "@/lib/auth/permissions";
import { requireAdminPage } from "@/lib/auth/admin-session";
import { PROBLEM_LABELS, STANCE_LABELS, STATUS_LABELS, STATUS_SHORT, STATUS_TONE, type StatusKey } from "@/lib/constants";
import { DetailButton } from "@/components/admin/Participations";
import { Badge, EmptyState } from "@/components/ui/Feedback";

export const dynamic = "force-dynamic";
const PAGE = 25;

type Sort = "serial_desc" | "serial_asc" | "date_desc" | "date_asc" | "risk_desc";

export default async function Participations({
  searchParams
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const admin = await requireAdminPage("participations:read");
  const page = Math.max(1, Math.min(100_000, Number(sp.page) || 1));
  const sort: Sort = (["serial_desc", "serial_asc", "date_desc", "date_asc", "risk_desc"] as const).includes(sp.sort as Sort)
    ? (sp.sort as Sort)
    : "serial_desc";

  const where: Prisma.VoteWhereInput = {};
  if (sp.status && sp.status in STATUS_LABELS) where.status = sp.status as StatusKey;
  const q = sp.q?.trim().slice(0, 60);
  if (q) {
    const asNum = /^\d{1,9}$/.test(q) ? Number(q) : null;
    where.OR = [...(asNum !== null ? [{ serial: asNum }] : []), { displayName: { contains: q, mode: "insensitive" } }];
  }

  const orderBy: Prisma.VoteOrderByWithRelationInput =
    sort === "serial_asc" ? { serial: "asc" } : sort === "date_desc" ? { createdAt: "desc" } : sort === "date_asc" ? { createdAt: "asc" } : sort === "risk_desc" ? { riskScore: "desc" } : { serial: "desc" };

  const [rows, total] = await Promise.all([
    prisma.vote.findMany({ where, orderBy, skip: (page - 1) * PAGE, take: PAGE, include: { governorate: true, category: true } }),
    prisma.vote.count({ where })
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const canReview = can(admin.role, "participations:review");

  const qs = (patch: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    const merged = { status: sp.status, q, sort, page: String(page), ...patch };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "" && v !== null) params.set(k, String(v));
    return `?${params.toString()}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">المشاركات</h1>
          <p className="mt-1 text-[13px] text-ink-muted">
            {total.toLocaleString("en-US")} صف مطابق · صفحة {page} من {pages}
          </p>
        </div>
        <form method="get" className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="status" className="mb-1 block text-[11px] text-ink-faint">الحالة</label>
            <select id="status" name="status" defaultValue={sp.status ?? ""} className="field !min-h-9 !w-auto !py-1 text-[13px]">
              <option value="">كل الحالات</option>
              {(Object.keys(STATUS_LABELS) as StatusKey[]).filter((k) => k !== "VERIFIED").map((k) => (
                <option key={k} value={k}>{STATUS_LABELS[k]}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sort" className="mb-1 block text-[11px] text-ink-faint">الترتيب</label>
            <select id="sort" name="sort" defaultValue={sort} className="field !min-h-9 !w-auto !py-1 text-[13px]">
              <option value="serial_desc">الأحدث رقماً</option>
              <option value="serial_asc">الأقدم رقماً</option>
              <option value="date_desc">الأحدث تاريخاً</option>
              <option value="date_asc">الأقدم تاريخاً</option>
              <option value="risk_desc">الأعلى خطورة</option>
            </select>
          </div>
          <div>
            <label htmlFor="q" className="mb-1 block text-[11px] text-ink-faint">بحث</label>
            <input id="q" name="q" defaultValue={q} placeholder="رقم تسلسلي أو اسم" className="field !min-h-9 !w-44 !py-1 text-[13px]" />
          </div>
          <button className="btn-secondary btn-sm">تطبيق</button>
          {(q || sp.status || sort !== "serial_desc") && (
            <Link href="/admin/participations" className="btn-ghost btn-sm">مسح</Link>
          )}
        </form>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="لا نتائج مطابقة" body="جرّب تغيير الحالة أو كلمة البحث." />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <caption className="sr-only">قائمة المشاركات</caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">الحالة</th>
                <th scope="col">المحافظة</th>
                <th scope="col">الفئة</th>
                <th scope="col">المشكلة</th>
                <th scope="col">الموقف</th>
                <th scope="col">المخاطر</th>
                <th scope="col">التاريخ</th>
                <th scope="col"><span className="sr-only">إجراءات</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="tnum" dir="ltr">{r.serial}</td>
                  <td>
                    <Badge tone={STATUS_TONE[r.status]}>{STATUS_SHORT[r.status]}</Badge>
                    {r.rejectReason && <p className="mt-1 max-w-[160px] truncate text-[11px] text-danger" title={r.rejectReason}>{r.rejectReason}</p>}
                  </td>
                  <td>{r.governorate.nameAr}</td>
                  <td className="text-ink-muted">{r.category.nameAr}</td>
                  <td className="text-ink-muted">{r.problems.map((k) => PROBLEM_LABELS[k]).join(" · ")}</td>
                  <td className="text-ink-muted">{STANCE_LABELS[r.stance]}</td>
                  <td className={r.riskScore >= 50 ? "tnum text-danger" : "tnum text-ink-muted"}>{r.riskScore}</td>
                  <td className="whitespace-nowrap text-[12px] text-ink-faint" dir="ltr">
                    {r.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                  </td>
                  <td><DetailButton id={r.id} serial={r.serial} canReview={canReview} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <nav className="flex items-center justify-center gap-2" aria-label="التنقل بين الصفحات">
        {page > 1 && <Link className="btn-secondary btn-sm" href={qs({ page: page - 1 })}>السابق</Link>}
        <span className="text-[12px] text-ink-muted">{page} / {pages}</span>
        {page < pages && <Link className="btn-secondary btn-sm" href={qs({ page: page + 1 })}>التالي</Link>}
      </nav>
    </div>
  );
}
