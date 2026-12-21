import { env, telegramEnabled } from "@/lib/env";

export type BotChatState = "yes" | "no" | "unknown";

/**
 * Whether the bot already has a chat with this Telegram user, i.e. they pressed Start at least once.
 *
 * Telegram refuses every bot message to a user who never started the conversation ("chat not found"),
 * and a Telegram Login on the website does not create that chat. getChat is the read-only way to ask:
 * it answers 400 "chat not found" for those accounts and sends nothing.
 */
export async function botHasChat(chatId: string): Promise<BotChatState> {
  if (!telegramEnabled() || !/^\d{1,20}$/.test(chatId)) return "unknown";
  const botToken = env().TELEGRAM_BOT_TOKEN as string;
  const res = await fetch(`https://api.telegram.org/bot${botToken}/getChat?chat_id=${encodeURIComponent(chatId)}`, {
    signal: AbortSignal.timeout(6000)
  }).catch(() => null);
  if (!res) return "unknown";
  const body = (await res.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
  if (!body) return "unknown";
  if (body.ok) return "yes";
  return /chat not found/i.test(body.description ?? "") ? "no" : "unknown";
}
