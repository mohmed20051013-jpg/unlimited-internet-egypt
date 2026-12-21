import { env, telegramEnabled } from "@/lib/env";
import { verifyUrl } from "@/lib/services/cards";
import { logSecurityEvent } from "@/lib/security/events";
import { SITE_NAME } from "@/lib/constants";

export type NotifyResult = { sent: boolean; description?: string; errorCode?: number; reason?: string };

/**
 * Sends the voter their card image and a short congratulation.
 *
 * Telegram only lets a bot message someone who started a chat with it, so this fails with
 * "chat not found" for people who signed in with the Telegram widget but never opened the bot.
 * The card page shows them a "start the bot" link for exactly that case.
 */
export async function notifyVoterOfCard(input: {
  chatId: string;
  token: string;
  name?: string | null;
  serial?: number | null;
  testPrefix?: string;
}): Promise<NotifyResult> {
  if (!telegramEnabled()) return { sent: false, reason: "telegram_disabled" };
  const botToken = env().TELEGRAM_BOT_TOKEN as string;
  const site = env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const link = verifyUrl(input.token);
  const who = input.name?.trim() ? ` يا ${input.name.trim()}` : "";
  const rank = input.serial === null || input.serial === undefined ? "" : `\nترتيبك الحالي: #${input.serial}`;
  const caption = `${input.testPrefix ?? ""}مبروك${who} 🎉\nمشاركتك في استطلاع «${SITE_NAME}» وصلت.${rank}\nبطاقتك: ${link}`;

  const form = new FormData();
  form.append("chat_id", input.chatId);
  form.append("photo", `${site}/api/cards/${input.token}/image`);
  form.append("caption", caption);
  form.append("parse_mode", "HTML");

  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(10000)
  }).catch(() => null);

  if (!res) {
    await logSecurityEvent({ type: "TELEGRAM_NOTIFY_FAILED", severity: "WARN", detail: { reason: "network" } });
    return { sent: false, reason: "network" };
  }
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; error_code?: number };
  if (body.ok) return { sent: true };
  // The card image can fail (Telegram could not fetch it); the words still matter, so retry as text.
  if (body.error_code === 400 && !/chat not found/i.test(body.description ?? "")) {
    const retry = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: input.chatId, text: caption, parse_mode: "HTML" }),
      signal: AbortSignal.timeout(10000)
    }).catch(() => null);
    const retryBody = retry ? ((await retry.json().catch(() => ({}))) as { ok?: boolean }) : {};
    if (retryBody.ok) return { sent: true, description: `photo failed: ${body.description ?? ""}` };
  }
  await logSecurityEvent({
    type: "TELEGRAM_NOTIFY_FAILED",
    severity: "WARN",
    detail: { code: body.error_code ?? res.status, description: (body.description ?? "").slice(0, 160) }
  });
  return { sent: false, description: body.description, errorCode: body.error_code ?? res.status };
}
