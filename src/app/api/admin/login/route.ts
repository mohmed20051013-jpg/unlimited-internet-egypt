import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { env } from "@/lib/env";
import { ADMIN_COOKIE, adminCookieOptions, audit, consumeTotpStep, createAdminSession, describeUserAgent } from "@/lib/auth/admin-session";
import { apiError, assertSameOrigin, ipHash, json, limitOr429, readJson } from "@/lib/security/request";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { decryptSecret, verifyTotp } from "@/lib/security/totp";
import { hmacHex } from "@/lib/security/tokens";
import { logSecurityEvent } from "@/lib/security/events";

export const dynamic = "force-dynamic";

const schema = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200), totp: z.string().regex(/^\d{6}$/) }).strict();
const MAX_FAILS = 10;
const LOCK_MS = 15 * 60_000;
const GENERIC = "بيانات الدخول غير صحيحة";

let dummyHash: Promise<string> | null = null; // equalises timing for unknown emails

export async function POST(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const ip = ipHash(req);
  const limited = await limitOr429(req, "adminLogin");
  if (limited) return limited;

  const raw = await readJson(req, 2048);
  if (raw instanceof NextResponse) return raw;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return apiError("invalid", GENERIC, 401);
  const email = parsed.data.email.toLowerCase();

  const perEmail = await limitOr429(req, "adminLogin", `:${hmacHex(env().IP_HMAC_SECRET, email).slice(0, 16)}`);
  if (perEmail) return perEmail;

  const admin = await prisma.adminUser.findUnique({ where: { email }, include: { role: true } });
  dummyHash ??= hashPassword("dummy-password-for-timing");
  const passOk = await verifyPassword(parsed.data.password, admin?.passwordHash ?? (await dummyHash));

  const locked = !!admin?.lockedUntil && admin.lockedUntil > new Date();
  let step: number | null = null;
  if (admin && passOk && !locked) {
    step = verifyTotp(decryptSecret(env().ADMIN_TOTP_ENC_KEY, admin.totpSecretEnc), parsed.data.totp);
  }
  // A correct password plus a replayed TOTP code is not a login: the step must advance.
  const totpOk = step !== null && (await consumeTotpStep(admin!.id, step));

  if (!admin || !admin.active || !passOk || !totpOk || locked) {
    if (admin && !locked) {
      const fails = admin.failedLogins + 1;
      await prisma.adminUser.update({ where: { id: admin.id }, data: { failedLogins: fails, lockedUntil: fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MS) : null } });
    }
    await logSecurityEvent({ type: "ADMIN_LOGIN_FAILED", severity: "WARN", ipHash: ip, path: "/api/admin/login", detail: { known: !!admin, locked } });
    await audit(admin?.id ?? null, "login_failed", { type: "admin", id: admin?.id }, undefined, ip);
    return apiError("invalid", GENERIC, 401);
  }

  const ua = req.headers.get("user-agent");
  const previous = await prisma.adminSession.findFirst({ where: { adminId: admin.id }, orderBy: { lastSeenAt: "desc" } });
  const newDevice = !previous || (previous.ipHash && previous.ipHash !== ip);

  await prisma.adminUser.update({ where: { id: admin.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await prisma.adminSession.deleteMany({ where: { adminId: admin.id, absoluteExpiresAt: { lt: new Date() } } });
  const { token, maxAgeSec } = await createAdminSession(admin.id, ip);
  await audit(admin.id, "login", { type: "admin", id: admin.id }, { device: describeUserAgent(ua), newDevice }, ip);
  if (newDevice) {
    // Visible in the admin's own security page and in the security event feed.
    await logSecurityEvent({ type: "ADMIN_LOGIN_NEW_DEVICE", severity: "WARN", ipHash: ip, path: "/api/admin/login", detail: { admin: admin.email } });
  }

  const res = json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, token, adminCookieOptions(maxAgeSec));
  return res;
}
