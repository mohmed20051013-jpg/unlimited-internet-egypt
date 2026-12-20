import { cookies } from "next/headers";
import { json } from "@/lib/security/request";
import { readTelegramBinding, TELEGRAM_BINDING_COOKIE, TELEGRAM_NAME_COOKIE } from "@/lib/telegram";
import { env, telegramEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Tells the page whether this browser already completed Telegram login in the last 15 minutes. */
export async function GET() {
  if (!telegramEnabled()) return json({ connected: false, available: false, displayName: null });
  const jar = await cookies();
  const bound = readTelegramBinding(env().FORM_SIGNING_SECRET, jar.get(TELEGRAM_BINDING_COOKIE)?.value);
  const rawName = jar.get(TELEGRAM_NAME_COOKIE)?.value;
  return json({ connected: bound.ok, available: true, displayName: bound.ok && rawName ? decodeURIComponent(rawName) : null });
}
