import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { env, telegramEnabled } from "@/lib/env";
import { signTelegramBinding, verifyTelegramAuth, TELEGRAM_BINDING_COOKIE, TELEGRAM_BINDING_TTL_SEC, TELEGRAM_NAME_COOKIE } from "@/lib/telegram";
import { logSecurityEvent } from "@/lib/security/events";

export const dynamic = "force-dynamic";
export const metadata = { title: "الدخول بتيليجرام", robots: { index: false, follow: false } };

/**
 * Telegram's return URL. The payload arrives in the query string and is verified here, on the
 * server, before anything is stored. Only a short-lived signed binding and a display name are
 * kept in cookies; the Telegram id itself never reaches the browser.
 */
export default async function TelegramCallback({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  if (!telegramEnabled()) redirect("/vote?tg=disabled");

  const payload: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(sp)) payload[k] = Array.isArray(v) ? v[0] : v;

  const check = verifyTelegramAuth(payload, env().TELEGRAM_BOT_TOKEN as string);
  if (!check.ok) {
    await logSecurityEvent({ type: "TELEGRAM_AUTH_REJECTED", severity: "WARN", path: "/auth/telegram", detail: { reason: check.reason } });
    redirect("/vote?tg=error");
  }

  const jar = await cookies();
  const secure = process.env.NODE_ENV === "production";
  jar.set(TELEGRAM_BINDING_COOKIE, signTelegramBinding(env().FORM_SIGNING_SECRET, check.id, TELEGRAM_BINDING_TTL_SEC), {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: TELEGRAM_BINDING_TTL_SEC
  });
  jar.set(TELEGRAM_NAME_COOKIE, encodeURIComponent(check.displayName), { httpOnly: false, secure, sameSite: "lax", path: "/", maxAge: TELEGRAM_BINDING_TTL_SEC });
  await logSecurityEvent({ type: "TELEGRAM_AUTH_OK", severity: "INFO", path: "/auth/telegram" });
  redirect("/vote?tg=ok");
}
