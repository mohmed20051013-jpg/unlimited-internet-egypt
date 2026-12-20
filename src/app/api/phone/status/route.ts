import { NextResponse } from "next/server";
import { json, limitOr429 } from "@/lib/security/request";
import { getChallenge, issuePhoneBinding } from "@/lib/services/phone-challenge";
import { PHONE_COOKIE, readPhoneBinding } from "@/lib/phone-binding";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Polled by the vote page while the visitor shares their number in the bot.
 * When the challenge is verified it also sets the httpOnly binding cookie, so the vote POST
 * carries the proof without the page ever seeing the phone hash.
 */
export async function GET(req: Request) {
  const limited = await limitOr429(req, "phoneStatus");
  if (limited) return limited;

  const jar = req.headers.get("cookie") || "";
  const bound = readPhoneBinding(env().FORM_SIGNING_SECRET, new RegExp(`(?:^|;\\s*)${PHONE_COOKIE}=([^;]+)`).exec(jar)?.[1]);
  if (bound.ok) return json({ ok: true, status: "VERIFIED", bound: true });

  const token = new URL(req.url).searchParams.get("token") || "";
  const challenge = await getChallenge(token);
  if (!challenge) return json({ ok: true, status: "UNKNOWN", bound: false });

  if (challenge.status === "VERIFIED" && challenge.phoneHash) {
    const res = json({ ok: true, status: "VERIFIED", bound: true });
    res.cookies.set(PHONE_COOKIE, issuePhoneBinding(challenge.phoneHash), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 3600
    });
    return res;
  }
  return json({ ok: true, status: challenge.status, bound: false });
}
