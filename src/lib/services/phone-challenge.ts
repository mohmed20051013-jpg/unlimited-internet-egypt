import { prisma } from "../db/prisma";
import { env } from "../env";
import { hmacHex, randomToken } from "../security/tokens";
import { signPhoneBinding, readPhoneBinding } from "../phone-binding";

export const CHALLENGE_TTL_MS = 10 * 60_000;

/** Creates a challenge and returns the deep link that opens the bot with it. */
export async function createChallenge(input: { country: string | null; ipHash: string }): Promise<{ token: string; deepLink: string; expiresAt: Date }> {
  const token = randomToken(24);
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);
  await prisma.phoneChallenge.create({ data: { token, country: input.country, ipHash: input.ipHash, expiresAt } });
  const bot = env().NEXT_PUBLIC_TELEGRAM_BOT_USERNAME as string;
  return { token, deepLink: `https://t.me/${bot}?start=ph_${token}`, expiresAt };
}

export async function getChallenge(token: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return null;
  const c = await prisma.phoneChallenge.findUnique({ where: { token } });
  if (!c) return null;
  if (c.status === "PENDING" && c.expiresAt.getTime() < Date.now()) {
    return { ...c, status: "EXPIRED" as const };
  }
  return c;
}

/** Marks a challenge verified (or rejected) and stores only the phone hash. */
export async function completeChallenge(token: string, input: { ok: boolean; phoneE164?: string | null; telegramId?: string | null }): Promise<void> {
  const phoneHash = input.phoneE164 ? hmacHex(env().PHONE_HMAC_SECRET, input.phoneE164) : null;
  await prisma.phoneChallenge.update({
    where: { token },
    data: {
      status: input.ok ? "VERIFIED" : "REJECTED",
      phoneHash,
      telegramId: input.telegramId ?? null,
      verifiedAt: input.ok ? new Date() : null
    }
  });
}

/** The cookie the browser presents when it submits a vote. */
export function issuePhoneBinding(phoneHash: string): string {
  return signPhoneBinding(env().FORM_SIGNING_SECRET, phoneHash);
}

export function readPhoneBindingFrom(cookieValue: string | undefined | null): string | null {
  const r = readPhoneBinding(env().FORM_SIGNING_SECRET, cookieValue);
  return r.ok ? r.hash : null;
}
