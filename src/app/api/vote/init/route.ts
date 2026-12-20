import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import { limitOr429 } from "@/lib/security/request";
import { PARTICIPANT_TOKEN_RE, randomToken, signStamp } from "@/lib/security/tokens";

export const dynamic = "force-dynamic";

/** Called when the vote form opens: sets the device token cookie (once) and a signed "form started" stamp. */
export async function GET(req: Request) {
  const limited = await limitOr429(req, "voteInit");
  if (limited) return limited;

  const cookieHeader = req.headers.get("cookie") || "";
  const existing = /(?:^|;\s*)uim_pid=([^;]+)/.exec(cookieHeader)?.[1];
  const pid = existing && PARTICIPANT_TOKEN_RE.test(existing) ? existing : randomToken(32);

  const res = NextResponse.json({ ok: true, idempotencyKey: randomUUID() }, { headers: { "Cache-Control": "no-store" } });
  const secure = process.env.NODE_ENV === "production";
  if (pid !== existing) {
    res.cookies.set("uim_pid", pid, { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 400 });
  }
  res.cookies.set("uim_form", signStamp(env().FORM_SIGNING_SECRET, Date.now()), { httpOnly: true, secure, sameSite: "lax", path: "/", maxAge: 60 * 60 });
  return res;
}
