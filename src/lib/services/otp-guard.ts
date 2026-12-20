import { prisma } from "../db/prisma";

/**
 * Guards for the optional phone-verification flow.
 *
 * Everything here is enforced against the database (not just Redis), so the limits hold even
 * when the cache is cold or Redis is down. Redis is used only as a fast pre-check where it
 * cannot weaken a limit: the database count is always the authority.
 *
 * The SMS provider holds the code; this service never sees, stores or logs it.
 */

export const OTP_TTL_MS = 10 * 60_000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_COOLDOWN_MS = 60_000;
export const MAX_SENDS_PER_PHONE_HOUR = 3;
export const MAX_SENDS_PER_PHONE_DAY = 5;
export const MAX_SENDS_PER_CARD_DAY = 5;
export const MAX_SENDS_PER_IP_DAY = 10;

export type StartBlock = { ok: false; code: "cooldown" | "phone_limit" | "card_limit" | "ip_limit"; retryAfterSec: number; message: string };
export type StartAllowed = { ok: true };

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

/**
 * Decides whether a new challenge may be sent, then invalidates any earlier unused challenge
 * for the same participation. Called before the provider is contacted.
 */
export async function reserveOtpSend(input: { voteId: string; phoneHash: string; ipHash: string }): Promise<StartBlock | StartAllowed> {
  const now = Date.now();
  const since = (ms: number) => new Date(now - ms);

  const [last, phoneHour, phoneDay, cardDay, ipDay] = await Promise.all([
    prisma.verificationToken.findFirst({ where: { voteId: input.voteId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
    prisma.verificationToken.count({ where: { phoneHash: input.phoneHash, createdAt: { gte: since(60 * MIN) } } }),
    prisma.verificationToken.count({ where: { phoneHash: input.phoneHash, createdAt: { gte: since(DAY) } } }),
    prisma.verificationToken.count({ where: { voteId: input.voteId, createdAt: { gte: since(DAY) } } }),
    prisma.verificationToken.count({ where: { ipHash: input.ipHash, createdAt: { gte: since(DAY) } } })
  ]);

  if (last) {
    const waitMs = last.createdAt.getTime() + OTP_COOLDOWN_MS - now;
    if (waitMs > 0) {
      return { ok: false, code: "cooldown", retryAfterSec: Math.ceil(waitMs / 1000), message: `انتظر ${Math.ceil(waitMs / 1000)} ثانية قبل طلب رمز جديد.` };
    }
  }
  if (phoneHour >= MAX_SENDS_PER_PHONE_HOUR || phoneDay >= MAX_SENDS_PER_PHONE_DAY) {
    return { ok: false, code: "phone_limit", retryAfterSec: 3600, message: "تم إرسال رموز كثيرة إلى هذا الرقم. حاول بعد ساعة." };
  }
  if (cardDay >= MAX_SENDS_PER_CARD_DAY) {
    return { ok: false, code: "card_limit", retryAfterSec: 3600, message: "تجاوزت هذه المشاركة الحد اليومي لطلب الرموز." };
  }
  if (ipDay >= MAX_SENDS_PER_IP_DAY) {
    return { ok: false, code: "ip_limit", retryAfterSec: 3600, message: "تجاوز هذا الاتصال الحد اليومي لطلب الرموز." };
  }

  // A new code replaces the old one: earlier unused challenges are burned so only one is live.
  await prisma.verificationToken.updateMany({
    where: { voteId: input.voteId, consumedAt: null },
    data: { consumedAt: new Date() }
  });

  await prisma.verificationToken.create({
    data: { voteId: input.voteId, purpose: "OTP_PHONE", phoneHash: input.phoneHash, ipHash: input.ipHash, expiresAt: new Date(now + OTP_TTL_MS) }
  });
  return { ok: true };
}

/** Burns the freshly created challenge when the provider refuses to send, so it cannot be reused. */
export async function cancelLatestChallenge(voteId: string): Promise<void> {
  await prisma.verificationToken.updateMany({ where: { voteId, consumedAt: null }, data: { consumedAt: new Date() } });
}

export type ChallengeState =
  | { ok: false; code: "no_challenge" | "expired" | "too_many_attempts"; message: string }
  | { ok: true; challengeId: string };

/** Loads the live challenge and counts an attempt atomically (no double-spend under concurrency). */
export async function takeOtpAttempt(input: { voteId: string; phoneHash: string }): Promise<ChallengeState> {
  const challenge = await prisma.verificationToken.findFirst({
    where: { voteId: input.voteId, phoneHash: input.phoneHash, consumedAt: null },
    orderBy: { createdAt: "desc" }
  });
  if (!challenge) return { ok: false, code: "no_challenge", message: "اطلب رمزاً جديداً أولاً." };
  if (challenge.expiresAt.getTime() < Date.now()) {
    await prisma.verificationToken.update({ where: { id: challenge.id }, data: { consumedAt: new Date() } });
    return { ok: false, code: "expired", message: "انتهت صلاحية الرمز. اطلب رمزاً جديداً." };
  }
  if (challenge.attempts >= OTP_MAX_ATTEMPTS) return { ok: false, code: "too_many_attempts", message: "تجاوزت عدد المحاولات. اطلب رمزاً جديداً." };

  // Conditional update: two parallel guesses cannot both take the last attempt.
  const taken = await prisma.verificationToken.updateMany({
    where: { id: challenge.id, attempts: { lt: OTP_MAX_ATTEMPTS }, consumedAt: null },
    data: { attempts: { increment: 1 } }
  });
  if (taken.count === 0) return { ok: false, code: "too_many_attempts", message: "تجاوزت عدد المحاولات. اطلب رمزاً جديداً." };
  return { ok: true, challengeId: challenge.id };
}

export async function consumeChallenge(challengeId: string): Promise<void> {
  await prisma.verificationToken.update({ where: { id: challengeId }, data: { consumedAt: new Date() } });
}
