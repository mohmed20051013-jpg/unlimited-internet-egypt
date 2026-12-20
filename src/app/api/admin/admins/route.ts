import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { env } from "@/lib/env";
import { audit, requireAdminApi } from "@/lib/auth/admin-session";
import { apiError, assertSameOrigin, ipHash, json, readJson } from "@/lib/security/request";
import { hashPassword, passwordPolicyError } from "@/lib/security/password";
import { encryptSecret, generateTotpSecret, otpauthUri } from "@/lib/security/totp";
import { logSecurityEvent } from "@/lib/security/events";

export const dynamic = "force-dynamic";

const ROLES = ["SUPER_ADMIN", "SECURITY_ADMIN", "MODERATOR", "ANALYTICS_VIEWER"] as const;

const createSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(200),
    role: z.enum(ROLES),
    password: z.string().min(1).max(200),
    totp: z.string().regex(/^\d{6}$/)
  })
  .strict();

/**
 * Creates an admin. 2FA is mandatory, so the server generates the TOTP secret and returns it
 * exactly once (with an otpauth URI and QR) for the super admin to hand over over a secure
 * channel. The password is chosen by the creator; no default or generated password exists.
 */
export async function POST(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const raw = await readJson(req, 2048);
  if (raw instanceof NextResponse) return raw;
  const parsed = createSchema.safeParse(raw);
  if (!parsed.success) return apiError("validation", "بيانات غير صالحة", 400);

  const auth = await requireAdminApi("admins:manage", { sensitive: true, totp: parsed.data.totp });
  if ("error" in auth) return auth.error;

  const pwErr = passwordPolicyError(parsed.data.password);
  if (pwErr) return apiError("weak_password", pwErr, 400);

  const role = await prisma.adminRole.findUnique({ where: { key: parsed.data.role } });
  if (!role) return apiError("not_found", "دور غير موجود", 404);

  const existing = await prisma.adminUser.findUnique({ where: { email: parsed.data.email } });
  if (existing) return apiError("exists", "يوجد مشرف بهذا البريد بالفعل", 409);

  const secret = generateTotpSecret();
  const created = await prisma.adminUser.create({
    data: {
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      totpSecretEnc: encryptSecret(env().ADMIN_TOTP_ENC_KEY, secret),
      roleId: role.id
    }
  });

  const uri = otpauthUri(secret, created.email);
  const qr = await QRCode.toDataURL(uri, { margin: 1, width: 240, color: { dark: "#08121F", light: "#FFFFFF" } });

  await audit(auth.admin.id, "admin_created", { type: "admin", id: created.id }, { email: created.email, role: parsed.data.role }, ipHash(req));
  await logSecurityEvent({ type: "ADMIN_CREATED", severity: "WARN", ipHash: ipHash(req), detail: { email: created.email, role: parsed.data.role, by: auth.admin.email } });

  return json({ ok: true, id: created.id, secret, otpauthUri: uri, qr });
}

const patchSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("set_role"),
      id: z.string().uuid(),
      role: z.enum(ROLES),
      totp: z.string().regex(/^\d{6}$/)
    })
    .strict(),
  z.object({ action: z.enum(["deactivate", "activate"]), id: z.string().uuid(), totp: z.string().regex(/^\d{6}$/) }).strict()
]);

/** Changes a role or disables/enables an account. Every change ends that admin's sessions. */
export async function PATCH(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const raw = await readJson(req, 1024);
  if (raw instanceof NextResponse) return raw;
  const parsed = patchSchema.safeParse(raw);
  if (!parsed.success) return apiError("validation", "بيانات غير صالحة", 400);

  const auth = await requireAdminApi("admins:manage", { sensitive: true, totp: parsed.data.totp });
  if ("error" in auth) return auth.error;
  if (parsed.data.id === auth.admin.id) return apiError("self_change", "لا يمكنك تعديل حسابك بنفسك", 409);

  const target = await prisma.adminUser.findUnique({ where: { id: parsed.data.id }, include: { role: true } });
  if (!target) return apiError("not_found", "غير موجود", 404);

  const superCount = await prisma.adminUser.count({ where: { active: true, role: { key: "SUPER_ADMIN" } } });
  const losesSuper =
    target.role.key === "SUPER_ADMIN" && target.active && (parsed.data.action === "deactivate" || (parsed.data.action === "set_role" && parsed.data.role !== "SUPER_ADMIN"));
  if (losesSuper && superCount <= 1) return apiError("last_super", "لا يمكن إزالة آخر مدير عام", 409);

  if (parsed.data.action === "set_role") {
    const role = await prisma.adminRole.findUnique({ where: { key: parsed.data.role } });
    if (!role) return apiError("not_found", "دور غير موجود", 404);
    await prisma.adminUser.update({ where: { id: target.id }, data: { roleId: role.id } });
    await prisma.adminSession.deleteMany({ where: { adminId: target.id } });
    await audit(auth.admin.id, "admin_role_changed", { type: "admin", id: target.id }, { from: target.role.key, to: parsed.data.role }, ipHash(req));
    await logSecurityEvent({ type: "ADMIN_ROLE_CHANGED", severity: "WARN", ipHash: ipHash(req), detail: { email: target.email, from: target.role.key, to: parsed.data.role } });
  } else {
    const active = parsed.data.action === "activate";
    await prisma.adminUser.update({ where: { id: target.id }, data: { active } });
    if (!active) await prisma.adminSession.deleteMany({ where: { adminId: target.id } });
    await audit(auth.admin.id, active ? "admin_activated" : "admin_deactivated", { type: "admin", id: target.id }, undefined, ipHash(req));
    await logSecurityEvent({ type: active ? "ADMIN_ACTIVATED" : "ADMIN_DEACTIVATED", severity: "WARN", ipHash: ipHash(req), detail: { email: target.email } });
  }
  return json({ ok: true });
}
