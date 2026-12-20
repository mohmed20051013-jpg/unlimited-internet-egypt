import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { audit, requireAdminApi } from "@/lib/auth/admin-session";
import { apiError, assertSameOrigin, ipHash, json, readJson } from "@/lib/security/request";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    adminId: z.string().uuid(),
    /** Omit to end every session of that admin. */
    sessionId: z.string().uuid().optional(),
    totp: z.string().regex(/^\d{6}$/)
  })
  .strict();

/** Lists the active sessions of one admin (never the tokens themselves, only metadata). */
export async function GET(req: Request) {
  const auth = await requireAdminApi("admins:manage");
  if ("error" in auth) return auth.error;
  const adminId = new URL(req.url).searchParams.get("adminId");
  if (!adminId || !/^[0-9a-f-]{36}$/i.test(adminId)) return apiError("validation", "معرّف غير صالح", 400);

  const sessions = await prisma.adminSession.findMany({
    where: { adminId, absoluteExpiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: "desc" },
    select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, absoluteExpiresAt: true, ipHash: true, userAgent: true }
  });
  return json({
    ok: true,
    current: auth.admin.sessionId,
    sessions: sessions.map((s) => ({
      id: s.id,
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      expiresAt: s.expiresAt,
      absoluteExpiresAt: s.absoluteExpiresAt,
      ipPrefix: s.ipHash?.slice(0, 8) ?? null,
      userAgent: s.userAgent
    }))
  });
}

/** Ends one session or all sessions of an admin. Requires a fresh TOTP code. */
export async function POST(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const raw = await readJson(req, 1024);
  if (raw instanceof NextResponse) return raw;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return apiError("validation", "بيانات غير صالحة", 400);

  const auth = await requireAdminApi("admins:manage", { sensitive: true, totp: parsed.data.totp });
  if ("error" in auth) return auth.error;

  const target = await prisma.adminUser.findUnique({ where: { id: parsed.data.adminId }, select: { email: true } });
  if (!target) return apiError("not_found", "غير موجود", 404);

  const result = parsed.data.sessionId
    ? await prisma.adminSession.deleteMany({ where: { id: parsed.data.sessionId, adminId: parsed.data.adminId } })
    : await prisma.adminSession.deleteMany({ where: { adminId: parsed.data.adminId } });

  await audit(
    auth.admin.id,
    parsed.data.sessionId ? "admin_session_revoked" : "admin_sessions_revoked",
    { type: "admin", id: parsed.data.adminId },
    { email: target.email, count: result.count },
    ipHash(req)
  );
  return json({ ok: true, revoked: result.count });
}
