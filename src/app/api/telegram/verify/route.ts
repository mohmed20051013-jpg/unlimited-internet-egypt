import { NextResponse } from "next/server";
import { z } from "zod";
import { env, telegramEnabled } from "@/lib/env";
import { apiError, assertSameOrigin, ipHash, json, limitOr429, readJson } from "@/lib/security/request";
import { signTelegramBinding, verifyTelegramAuth } from "@/lib/telegram";
import { ADMIN_COOKIE, adminCookieOptions } from "@/lib/auth/admin-session";
import { grantTelegramAdmin } from "@/lib/auth/telegram-admin";
import { logSecurityEvent } from "@/lib/security/events";

export const dynamic = "force-dynamic";

/** Telegram's Login payload. Extra keys are allowed because Telegram may add fields. */
const schema = z
  .object({
    id: z.union([z.string(), z.number()]),
    first_name: z.string().max(64).optional(),
    last_name: z.string().max(64).optional(),
    username: z.string().max(64).optional(),
    photo_url: z.string().max(400).optional(),
    auth_date: z.union([z.string(), z.number()]),
    hash: z.string().max(128)
  })
  .passthrough();

export async function POST(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  if (!telegramEnabled()) return apiError("telegram_disabled", "تسجيل الدخول بتيليجرام غير مفعّل", 404);

  const limited = await limitOr429(req, "telegram");
  if (limited) return limited;

  const raw = await readJson(req, 2048);
  if (raw instanceof NextResponse) return raw;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return apiError("validation", "بيانات غير صالحة", 400);

  const check = verifyTelegramAuth(parsed.data, env().TELEGRAM_BOT_TOKEN ?? "");
  if (!check.ok) {
    await logSecurityEvent({ type: "TELEGRAM_AUTH_REJECTED", severity: "WARN", ipHash: ipHash(req), path: "/api/telegram/verify", detail: { reason: check.reason } });
    const messages: Record<string, string> = {
      bad_signature: "تعذر التحقق من توقيع تيليجرام. أعد المحاولة من الزر.",
      expired: "انتهت صلاحية جلسة تيليجرام. سجّل الدخول من جديد.",
      future: "توقيت تيليجرام غير متوافق. تحقق من ساعة جهازك.",
      missing_fields: "بيانات تيليجرام غير مكتملة.",
      not_configured: "تسجيل الدخول بتيليجرام غير مفعّل."
    };
    return apiError(check.reason, messages[check.reason] ?? "تعذر التحقق", 401);
  }

  const binding = signTelegramBinding(env().FORM_SIGNING_SECRET, check.id);
  await logSecurityEvent({ type: "TELEGRAM_AUTH_OK", severity: "INFO", ipHash: ipHash(req), path: "/api/telegram/verify" });
  // Owner access: an id listed in ADMIN_TELEGRAM_IDS also gets a dashboard session.
  const granted = await grantTelegramAdmin(check.id, ipHash(req));
  // Only the display name leaves the server; the id itself stays inside the signed binding.
  const res = json({ ok: true, binding, displayName: check.displayName, admin: !!granted });
  if (granted) res.cookies.set(ADMIN_COOKIE, granted.token, adminCookieOptions(granted.maxAgeSec));
  return res;
}
