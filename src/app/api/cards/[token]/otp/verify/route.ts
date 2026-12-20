import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { env, otpEnabled } from "@/lib/env";
import { apiError, assertSameOrigin, ipHash, json, limitOr429, readJson } from "@/lib/security/request";
import { hmacHex, PUBLIC_TOKEN_RE } from "@/lib/security/tokens";
import { otpVerifySchema } from "@/lib/validation/vote";
import { checkOtp } from "@/lib/services/otp";
import { consumeChallenge, takeOtpAttempt } from "@/lib/services/otp-guard";
import { logSecurityEvent } from "@/lib/security/events";

export const dynamic = "force-dynamic";

/**
 * Verifies a phone code.
 * The attempt counter is consumed atomically before the provider is called, so parallel
 * guesses cannot exceed the limit. Success is written in one transaction; the partial unique
 * index on (phone_hash) WHERE result='PASSED' is what actually prevents one phone verifying
 * two participations under a race.
 */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const path = "/api/cards/[token]/otp/verify";
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  if (!otpEnabled()) return apiError("otp_disabled", "التحقق برقم الهاتف غير مفعل حالياً", 404);
  if (!PUBLIC_TOKEN_RE.test(token)) return apiError("not_found", "بطاقة غير موجودة", 404);

  const limited = await limitOr429(req, "otpVerify");
  if (limited) return limited;

  const raw = await readJson(req, 512);
  if (raw instanceof NextResponse) return raw;
  const parsed = otpVerifySchema.safeParse(raw);
  if (!parsed.success) return apiError("validation", "بيانات غير صالحة", 400);

  const card = await prisma.publicCard.findUnique({ where: { publicToken: token }, include: { vote: true } });
  if (!card || card.vote.status === "REJECTED") return apiError("not_found", "بطاقة غير موجودة", 404);
  if (card.vote.status === "VERIFIED") return apiError("already_verified", "مشاركتك موثقة بالفعل", 409);

  const phoneHash = hmacHex(env().PHONE_HMAC_SECRET, parsed.data.phone);
  const attempt = await takeOtpAttempt({ voteId: card.voteId, phoneHash });
  if (!attempt.ok) {
    const status = attempt.code === "too_many_attempts" ? 429 : 400;
    if (attempt.code === "too_many_attempts") {
      await logSecurityEvent({ type: "OTP_ATTEMPTS_EXCEEDED", severity: "WARN", ipHash: ipHash(req), path });
    }
    return apiError(attempt.code, attempt.message, status);
  }

  const ok = await checkOtp(parsed.data.phone, parsed.data.code);
  if (!ok) {
    await prisma.voteVerification.create({ data: { voteId: card.voteId, method: "PHONE_OTP", result: "FAILED", detail: "wrong_code" } });
    await logSecurityEvent({ type: "OTP_WRONG_CODE", severity: "INFO", ipHash: ipHash(req), path });
    return apiError("wrong_code", "الرمز غير صحيح", 400);
  }

  try {
    await prisma.$transaction([
      // The partial unique index rejects a second PASSED row for the same phone hash.
      prisma.voteVerification.create({ data: { voteId: card.voteId, method: "PHONE_OTP", result: "PASSED", phoneHash } }),
      prisma.verificationToken.update({ where: { id: attempt.challengeId }, data: { consumedAt: new Date() } }),
      // A suspicious (UNDER_REVIEW) participation stays under review: a phone does not override a moderator.
      prisma.vote.updateMany({ where: { id: card.voteId, status: { in: ["RECEIVED", "AUTO_VERIFIED"] } }, data: { status: "VERIFIED" } })
    ]);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      await consumeChallenge(attempt.challengeId);
      await logSecurityEvent({ type: "OTP_PHONE_REUSED", severity: "WARN", ipHash: ipHash(req), path });
      return apiError("phone_used", "هذا الرقم استُخدم في توثيق مشاركة أخرى", 409);
    }
    throw err;
  }

  await logSecurityEvent({ type: "OTP_VERIFIED", severity: "INFO", ipHash: ipHash(req), path });
  return json({ ok: true });
}
