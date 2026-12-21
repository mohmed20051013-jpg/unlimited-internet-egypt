import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { audit, requireAdminApi } from "@/lib/auth/admin-session";
import { apiError, assertSameOrigin, ipHash, json, readJson } from "@/lib/security/request";

export const dynamic = "force-dynamic";

/** Full record for the moderation detail panel: answers, verification levels, and the admin action log. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireAdminApi("participations:read");
  if ("error" in auth) return auth.error;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return apiError("not_found", "غير موجود", 404);

  const vote = await prisma.vote.findUnique({
    where: { id },
    include: {
      governorate: true,
      category: true,
      verifications: { orderBy: { createdAt: "asc" } },
      card: { select: { publicToken: true, createdAt: true } },
      reviewedBy: { select: { email: true } }
    }
  });
  if (!vote) return apiError("not_found", "غير موجود", 404);

  const actions = await prisma.auditLog.findMany({
    where: { targetType: "vote", targetId: id },
    orderBy: { id: "desc" },
    take: 50,
    include: { admin: { select: { email: true } } }
  });

  return json({
    ok: true,
    vote: {
      id: vote.id,
      serial: vote.serial,
      status: vote.status,
      createdAt: vote.createdAt,
      governorate: vote.governorate.nameAr,
      category: vote.category.nameAr,
      problems: vote.problems,
      renewals: vote.renewals,
      stance: vote.stance,
      displayName: vote.displayName,
      showNameInGallery: vote.showNameInGallery,
      consentVersion: vote.consentVersion,
      riskScore: vote.riskScore,
      riskFlags: vote.riskFlags,
      rejectReason: vote.rejectReason,
      reviewedAt: vote.reviewedAt,
      reviewedBy: vote.reviewedBy?.email ?? null,
      cardToken: vote.card?.publicToken ?? null,
      verifications: vote.verifications.map((v) => ({ method: v.method, result: v.result, detail: v.detail, createdAt: v.createdAt }))
    },
    actions: actions.map((a) => ({ id: a.id, action: a.action, admin: a.admin?.email ?? null, meta: a.meta, createdAt: a.createdAt }))
  });
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), totp: z.string().regex(/^\d{6}$/) }).strict(),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(3).max(300), totp: z.string().regex(/^\d{6}$/) }).strict()
]);

/**
 * Moderation only changes STATUS. Answers are immutable (DB trigger) and statistics are derived,
 * so an admin can never edit a number. Both actions need a fresh TOTP code, because approving
 * changes what the public statistics show.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return apiError("not_found", "غير موجود", 404);

  const raw = await readJson(req, 2048);
  if (raw instanceof NextResponse) return raw;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return apiError("validation", "بيانات غير صالحة", 400);

  const auth = await requireAdminApi("participations:review", { sensitive: true, totp: parsed.data.totp });
  if ("error" in auth) return auth.error;

  const vote = await prisma.vote.findUnique({ where: { id } });
  if (!vote) return apiError("not_found", "غير موجود", 404);

  if (parsed.data.action === "approve") {
    if (vote.status !== "UNDER_REVIEW") return apiError("bad_state", "يمكن قبول المشاركات قيد المراجعة فقط", 409);
    await prisma.vote.update({ where: { id: vote.id }, data: { status: "AUTO_VERIFIED", reviewedAt: new Date(), reviewedById: auth.admin.id, rejectReason: null } });
    await audit(auth.admin.id, "participation_approved", { type: "vote", id: vote.id }, { serial: vote.serial, from: vote.status }, ipHash(req));
  } else {
    if (vote.status === "REJECTED") return apiError("bad_state", "المشاركة مرفوضة بالفعل", 409);
    await prisma.vote.update({ where: { id: vote.id }, data: { status: "REJECTED", rejectReason: parsed.data.reason, reviewedAt: new Date(), reviewedById: auth.admin.id } });
    await audit(auth.admin.id, "participation_rejected", { type: "vote", id: vote.id }, { serial: vote.serial, from: vote.status, reason: parsed.data.reason }, ipHash(req));
  }
  return json({ ok: true });
}
