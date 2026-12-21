import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { audit, requireAdminApi } from "@/lib/auth/admin-session";
import { apiError, assertSameOrigin, ipHash, readJson } from "@/lib/security/request";
import { PROBLEM_LABELS, RENEWAL_LABELS, STANCE_LABELS, STATUS_LABELS } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z.object({ format: z.enum(["csv", "xlsx"]), totp: z.string() }).strict();
const MAX_ROWS = 200_000;
const HEADERS = ["الرقم التسلسلي", "التاريخ (UTC)", "المحافظة", "الفئة", "المشكلة", "مرات التجديد", "الموقف", "الحالة", "الاسم المعروض علناً"];

/** Spreadsheet formula-injection guard: cells starting with = + - @ are prefixed with an apostrophe. */
const safe = (v: string) => (/^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export async function POST(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const raw = await readJson(req, 512);
  if (raw instanceof NextResponse) return raw;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return apiError("validation", "بيانات غير صالحة", 400);

  const auth = await requireAdminApi("export:read", { sensitive: true, totp: parsed.data.totp });
  if ("error" in auth) return auth.error;

  const rows: string[][] = [];
  let cursor = 0;
  for (;;) {
    const batch = await prisma.vote.findMany({
      where: { serial: { gt: cursor } },
      orderBy: { serial: "asc" },
      take: 5000,
      include: { governorate: true, category: true }
    });
    if (!batch.length) break;
    for (const v of batch) {
      rows.push([
        String(v.serial),
        v.createdAt.toISOString(),
        v.governorate.nameAr,
        v.category.nameAr,
        v.problems.map((k) => PROBLEM_LABELS[k]).join(" | "),
        RENEWAL_LABELS[v.renewals],
        STANCE_LABELS[v.stance],
        STATUS_LABELS[v.status],
        // Data minimisation: a name leaves the database only if the participant consented to public display.
        v.showNameInGallery && v.displayName ? safe(v.displayName) : ""
      ]);
    }
    cursor = batch[batch.length - 1].serial;
    if (rows.length >= MAX_ROWS) break;
  }
  await audit(auth.admin.id, "export", { type: "participations" }, { format: parsed.data.format, rows: rows.length }, ipHash(req));

  const stamp = new Date().toISOString().slice(0, 10);
  if (parsed.data.format === "csv") {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const body = "\uFEFF" + [HEADERS, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
    return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="uie-${stamp}.csv"`, "Cache-Control": "no-store" } });
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("المشاركات", { views: [{ rightToLeft: true, state: "frozen", ySplit: 1 }] });
  ws.addRow(HEADERS).font = { bold: true };
  rows.forEach((r) => ws.addRow(r));
  ws.columns.forEach((c) => (c.width = 22));
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="uie-${stamp}.xlsx"`, "Cache-Control": "no-store" } });
}
