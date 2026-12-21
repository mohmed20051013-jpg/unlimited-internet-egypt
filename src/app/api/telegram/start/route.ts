import { NextResponse } from "next/server";
import { env, telegramEnabled } from "@/lib/env";
import { telegramAuthUrl } from "@/lib/telegram";
import { siteUrl } from "@/lib/site";
import { apiError } from "@/lib/security/request";

export const dynamic = "force-dynamic";

/** Sends the visitor to Telegram's own login page; Telegram returns to /auth/telegram. */
export async function GET(req: Request) {
  if (!telegramEnabled()) return apiError("telegram_disabled", "تسجيل الدخول بتيليجرام غير مفعّل", 404);
  const url = telegramAuthUrl(env().TELEGRAM_BOT_TOKEN as string, siteUrl());
  const params = new URL(req.url).searchParams;
  const next = params.get("next") || "";
  const popup = params.get("popup") === "1";
  const res = NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  if (popup) {
    res.cookies.set("uim_tg_popup", "1", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
  }
  if (next.startsWith("/") && !next.startsWith("//")) {
    res.cookies.set("uim_tg_next", next.slice(0, 200), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 600 });
  }
  return res;
}
