import { cookies } from "next/headers";
import { json } from "@/lib/security/request";
import { readTelegramBinding, TELEGRAM_BINDING_COOKIE } from "@/lib/telegram";
import { env, telegramEnabled } from "@/lib/env";
import { botHasChat } from "@/lib/services/telegram-chat";

export const dynamic = "force-dynamic";

/**
 * Tells the page whether this visitor signed in with Telegram and whether the bot can reach them.
 * `chat: "no"` means they never pressed Start, so no card message can arrive yet.
 */
export async function GET() {
  const botUsername = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? null;
  if (!telegramEnabled()) return json({ telegram: false, chat: "unknown", botUsername });
  const jar = await cookies();
  const bound = readTelegramBinding(env().FORM_SIGNING_SECRET, jar.get(TELEGRAM_BINDING_COOKIE)?.value);
  if (!bound.ok) return json({ telegram: false, chat: "unknown", botUsername });
  return json({ telegram: true, chat: await botHasChat(bound.id), botUsername });
}
