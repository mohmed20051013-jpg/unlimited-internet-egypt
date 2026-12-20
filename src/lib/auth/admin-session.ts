import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "../db/prisma";
import { env } from "../env";
import { randomToken, sha256Hex } from "../security/tokens";
import { decryptSecret, verifyTotp } from "../security/totp";
import { can, type Permission } from "./permissions";

export const ADMIN_COOKIE = "uim_admin";
const IDLE_MS = 30 * 60 * 1000;
const ABSOLUTE_MS = 8 * 3600 * 1000;

export type AdminContext = { id: string; email: string; role: string; sessionId: string; tgVerifiedAt: Date | null; telegramLinked: boolean };

/** A Telegram confirmation older than this does not count as "just verified". */
export const TG_REAUTH_WINDOW_MS = 5 * 60 * 1000;

/** A short, non-identifying label for the session list ("Chrome on Windows"). */
export function describeUserAgent(ua: string | null): string {
  if (!ua) return "غير معروف";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "متصفح";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} على ${os}` : browser;
}

/** Fresh random token on every login → no session fixation. Only the SHA-256 is stored. */
export async function createAdminSession(adminId: string, ipHash: string, tgVerifiedAt: Date | null = null) {
  const token = randomToken(32);
  const now = Date.now();
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  await prisma.adminSession.create({
    data: {
      adminId,
      tokenHash: sha256Hex(token),
      ipHash,
      userAgent: ua,
      tgVerifiedAt,
      expiresAt: new Date(now + IDLE_MS),
      absoluteExpiresAt: new Date(now + ABSOLUTE_MS)
    }
  });
  return { token, maxAgeSec: IDLE_MS / 1000 };
}

export function adminCookieOptions(maxAgeSec: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, path: "/", maxAge: maxAgeSec };
}

/** Validates the cookie, slides the idle window, returns null if invalid. */
export async function getAdmin(): Promise<AdminContext | null> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token || token.length > 128) return null;
  const session = await prisma.adminSession.findUnique({
    where: { tokenHash: sha256Hex(token) },
    include: { admin: { include: { role: true } } }
  });
  if (!session) return null;
  const now = new Date();
  if (session.expiresAt < now || session.absoluteExpiresAt < now || !session.admin.active) {
    await prisma.adminSession.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }
  const newExp = new Date(Math.min(now.getTime() + IDLE_MS, session.absoluteExpiresAt.getTime()));
  if (newExp.getTime() - session.expiresAt.getTime() > 60_000) {
    await prisma.adminSession.update({ where: { id: session.id }, data: { lastSeenAt: now, expiresAt: newExp } }).catch(() => undefined);
  }
  return {
    id: session.admin.id,
    email: session.admin.email,
    role: session.admin.role.key,
    sessionId: session.id,
    tgVerifiedAt: session.tgVerifiedAt,
    telegramLinked: session.admin.email.startsWith("tg-")
  };
}

/**
 * A TOTP code may be accepted once. The counter is advanced in a single conditional UPDATE, so
 * two parallel requests cannot both spend the same 30-second code (replay protection).
 */
export async function consumeTotpStep(adminId: string, step: number): Promise<boolean> {
  const r = await prisma.adminUser.updateMany({
    where: { id: adminId, OR: [{ totpLastStep: null }, { totpLastStep: { lt: step } }] },
    data: { totpLastStep: step }
  });
  return r.count === 1;
}

/** Verifies a code for an admin and consumes its time-step. Returns false on wrong code or replay. */
export async function verifyAdminTotp(adminId: string, code: string | null | undefined): Promise<boolean> {
  if (!code) return false;
  const row = await prisma.adminUser.findUnique({ where: { id: adminId }, select: { totpSecretEnc: true } });
  if (!row) return false;
  const step = verifyTotp(decryptSecret(env().ADMIN_TOTP_ENC_KEY, row.totpSecretEnc), code);
  if (step === null) return false;
  return consumeTotpStep(adminId, step);
}

/** For server components/pages: redirect to login or to /admin when the role lacks the permission. */
export async function requireAdminPage(permission?: Permission): Promise<AdminContext> {
  const admin = await getAdmin();
  if (!admin) redirect("/admin/login");
  if (permission && !can(admin.role, permission)) redirect("/admin?denied=1");
  return admin;
}

export type ApiAuth = { admin: AdminContext } | { error: Response };

/** For route handlers: authenticates, authorises, and optionally requires a FRESH TOTP code (re-verification for sensitive actions). */
export async function requireAdminApi(permission: Permission, opts: { totp?: string | null; sensitive?: boolean } = {}): Promise<ApiAuth> {
  const admin = await getAdmin();
  if (!admin) return { error: Response.json({ ok: false, code: "unauthenticated", message: "يجب تسجيل الدخول" }, { status: 401 }) };
  if (!can(admin.role, permission)) return { error: Response.json({ ok: false, code: "forbidden", message: "لا تملك الصلاحية" }, { status: 403 }) };
  if (opts.sensitive) {
    // A Telegram-linked admin re-confirms by signing in with Telegram again (fresh session, < 5 minutes).
    const fresh = admin.tgVerifiedAt && Date.now() - admin.tgVerifiedAt.getTime() < TG_REAUTH_WINDOW_MS;
    if (fresh) return { admin };
    if (admin.telegramLinked) {
      return {
        error: Response.json(
          { ok: false, code: "reauth_required", method: "telegram", message: "أكّد بتليجرام لإتمام العملية الحساسة." },
          { status: 401 }
        )
      };
    }
    const ok = await verifyAdminTotp(admin.id, opts.totp);
    if (!ok) {
      return {
        error: Response.json(
          { ok: false, code: "reauth_required", message: "أدخل رمز المصادقة الثنائية الحالي. لا يُقبل رمز استُخدم من قبل." },
          { status: 401 }
        )
      };
    }
  }
  return { admin };
}

export async function audit(adminId: string | null, action: string, target?: { type?: string; id?: string }, meta?: Record<string, unknown>, ipHash?: string) {
  try {
    await prisma.auditLog.create({
      data: { adminId, action, targetType: target?.type, targetId: target?.id, meta: (meta ?? undefined) as never, ipHash }
    });
  } catch (err) {
    console.error("[audit] failed to write", action, (err as Error).message);
  }
}
