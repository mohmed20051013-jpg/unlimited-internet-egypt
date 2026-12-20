import { NextResponse } from "next/server";
import { env, telegramEnabled } from "@/lib/env";
import { telegramAuthUrl } from "@/lib/telegram";
import { siteUrl } from "@/lib/site";
import { apiError } from "@/lib/security/request";

export const dynamic = "force-dynamic";

/** Sends the visitor to Telegram's own login page; Telegram returns to /auth/telegram. */
export async function GET() {
  if (!telegramEnabled()) return apiError("telegram_disabled", "تسجيل الدخول بتيليجرام غير مفعّل", 404);
  const url = telegramAuthUrl(env().TELEGRAM_BOT_TOKEN as string, siteUrl());
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
}
