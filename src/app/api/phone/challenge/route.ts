import { NextResponse } from "next/server";
import { env, telegramEnabled } from "@/lib/env";
import { apiError, assertSameOrigin, ipHash, json, limitOr429 } from "@/lib/security/request";
import { requestCountry } from "@/lib/country";
import { createChallenge } from "@/lib/services/phone-challenge";

export const dynamic = "force-dynamic";

/** Creates a one-time bot deep link so a visitor outside Egypt can prove a +20 number. */
export async function POST(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  if (!telegramEnabled()) return apiError("channel_unavailable", "التحقق عبر تيليجرام غير متاح حالياً", 503);
  const limited = await limitOr429(req, "phoneChallenge");
  if (limited) return limited;
  const country = requestCountry(req);
  const { token, deepLink, expiresAt } = await createChallenge({ country: country.code, ipHash: ipHash(req) });
  return json({ ok: true, token, deepLink, expiresAt, ttlMinutes: Math.round((expiresAt.getTime() - Date.now()) / 60000) });
}
