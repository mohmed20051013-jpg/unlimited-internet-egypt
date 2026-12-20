import { NextResponse } from "next/server";
import { TELEGRAM_BINDING_COOKIE, TELEGRAM_NAME_COOKIE } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/** Disconnects Telegram for this browser: the binding cookie is cleared. */
export async function GET(req: Request) {
  const res = NextResponse.redirect(new URL("/vote?tg=off", req.url), { status: 302 });
  res.cookies.set(TELEGRAM_BINDING_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(TELEGRAM_NAME_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
