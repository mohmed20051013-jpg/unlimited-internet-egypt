import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { env, otpEnabled } from "@/lib/env";
import { apiError, assertSameOrigin, getClientIp, ipHash, json, limitOr429, readJson } from "@/lib/security/request";
import { hmacHex, PUBLIC_TOKEN_RE } from "@/lib/security/tokens";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { otpStartSchema } from "@/lib/validation/vote";
import { cancelLatestChallenge, reserveOtpSend } from "@/lib/services/otp-guard";
import { startOtp } from "@/lib/services/otp";
import { getFlags } from "@/lib/cache/flags";
import { logSecurityEvent } from "@/lib/security/events";

export const dynamic = "force-dynamic";

/**
 * Starts a phone verification challenge.
 *
 * Abuse controls, in order: same-origin + custom header → global feature switch → per-IP and
 * per-card rate limits → strict body validation → Turnstile → per-phone/per-card/per-IP send
 * caps with a 60 s cooldown → one live challenge per participation. Only hashes are stored or
 * logged; the code itself never reaches this server.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const path = `/api/cards/[token]/otp/start`;
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  if (!otpEnabled()) return apiError("otp_disabled", "التحقق برقم الهاتف غير مفعل حالياً", 404);
  if (!PUBLIC_TOKEN_RE.test(token)) return apiError("not_found", "بطاقة غير موجودة", 404);

  const flags = await getFlags();
  if (flags.maintenance || flags.quarantine) return apiError("unavailable", "الخدمة متوقفة مؤقتاً", 503);

  const limited = (await limitOr429(req, "otpStart")) ?? (await limitOr429(req, "otpStart", `:${token}`));
  if (limited) return limited;

  const raw = await readJson(req, 1024);
  if (raw instanceof NextResponse) return raw;
  const parsed = otpStartSchema.safeParse(raw);
  if (!parsed.success) return json({ ok: false, code: "validation", message: parsed.error.issues[0]?.message ?? "بيانات غير صالحة" }, 400);

  const ts = await verifyTurnstile(parsed.data.turnstileToken, getClientIp(req));
  if (!ts.ok) {
    await logSecurityEvent({ type: "TURNSTILE_FAILED", ipHash: ipHash(req), path, detail: { step: "otp_start" } });
    return apiError("turnstile_failed", "تعذر التحقق من أنك لست روبوتاً", 403);
  }

  const card = await prisma.publicCard.findUnique({ where: { publicToken: token }, include: { vote: true } });
  if (!card || card.vote.status === "REJECTED") return apiError("not_found", "بطاقة غير موجودة", 404);
  if (card.vote.status === "VERIFIED") return apiError("already_verified", "مشاركتك موثقة بالفعل", 409);

  const phoneHash = hmacHex(env().PHONE_HMAC_SECRET, parsed.data.phone);
  const used = await prisma.voteVerification.findFirst({ where: { phoneHash, method: "PHONE_OTP", result: "PASSED" } });
  if (used) {
    await logSecurityEvent({ type: "OTP_PHONE_REUSED", severity: "WARN", ipHash: ipHash(req), path });
    return apiError("phone_used", "هذا الرقم استُخدم في توثيق مشاركة أخرى", 409);
  }

  const reserved = await reserveOtpSend({ voteId: card.voteId, phoneHash, ipHash: ipHash(req) });
  if (!reserved.ok) {
    await logSecurityEvent({ type: "OTP_SEND_BLOCKED", severity: "WARN", ipHash: ipHash(req), path, detail: { reason: reserved.code } });
    return apiError(reserved.code, reserved.message, 429, { "Retry-After": String(reserved.retryAfterSec) });
  }

  const sent = await startOtp(parsed.data.phone);
  if (!sent) {
    await cancelLatestChallenge(card.voteId);
    await logSecurityEvent({ type: "OTP_PROVIDER_FAILED", severity: "WARN", ipHash: ipHash(req), path });
    return apiError("otp_send_failed", "تعذر إرسال الرمز الآن. حاول لاحقاً.", 502);
  }

  await logSecurityEvent({ type: "OTP_SENT", severity: "INFO", ipHash: ipHash(req), path });
  return json({ ok: true, expiresInSec: 600, attemptsAllowed: 5 });
}
