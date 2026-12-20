import { NextResponse } from "next/server";
import { env, telegramEnabled } from "@/lib/env";
import { signTelegramBinding, verifyTelegramAuth, TELEGRAM_BINDING_COOKIE, TELEGRAM_BINDING_TTL_SEC, TELEGRAM_NAME_COOKIE } from "@/lib/telegram";
import { logSecurityEvent } from "@/lib/security/events";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Telegram's return URL. The payload arrives in the query string and is verified here, on the
 * server, before anything is stored. Only a short-lived signed binding and a display name are
 * kept in cookies; the Telegram id itself never reaches the browser.
 *
 * This is a route handler, not a page: cookies can only be written from a route handler or a
 * server action, and a page that tried to set them silently dropped them (the visitor came back
 * from Telegram unverified).
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (state: string) =>
    NextResponse.redirect(new URL(`/vote?tg=${state}`, siteUrl()), { status: 303, headers: { "Cache-Control": "no-store" } });

  if (!telegramEnabled()) return back("disabled");

  const payload: Record<string, unknown> = {};
  url.searchParams.forEach((value, key) => {
    payload[key] = value;
  });

  const check = verifyTelegramAuth(payload, env().TELEGRAM_BOT_TOKEN as string);
  if (!check.ok) {
    await logSecurityEvent({ type: "TELEGRAM_AUTH_REJECTED", severity: "WARN", path: "/auth/telegram", detail: { reason: check.reason } });
    return back("error");
  }

  const nextRaw = (req.headers.get("cookie") || "").split(";").map((c) => c.trim()).find((c) => c.startsWith("uim_tg_next="));
  const stored = nextRaw ? decodeURIComponent(nextRaw.slice("uim_tg_next=".length)) : "";
  const target = stored.startsWith("/") && !stored.startsWith("//") ? stored : "";
  const res = target
    ? NextResponse.redirect(new URL(`${target}${target.includes("?") ? "&" : "?"}tg=ok`, siteUrl()), { status: 303, headers: { "Cache-Control": "no-store" } })
    : back("ok");
  res.cookies.set("uim_tg_next", "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  const secure = process.env.NODE_ENV === "production";
  res.cookies.set(TELEGRAM_BINDING_COOKIE, signTelegramBinding(env().FORM_SIGNING_SECRET, check.id, TELEGRAM_BINDING_TTL_SEC), {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: TELEGRAM_BINDING_TTL_SEC
  });
  res.cookies.set(TELEGRAM_NAME_COOKIE, encodeURIComponent(check.displayName), { httpOnly: false, secure, sameSite: "lax", path: "/", maxAge: TELEGRAM_BINDING_TTL_SEC });
  await logSecurityEvent({ type: "TELEGRAM_AUTH_OK", severity: "INFO", path: "/auth/telegram" });
  return res;
}
