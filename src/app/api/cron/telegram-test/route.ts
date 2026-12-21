import { env } from "@/lib/env";
import { getCardByToken } from "@/lib/services/cards";
import { notifyVoterOfCard } from "@/lib/services/telegram-notify";

export const dynamic = "force-dynamic";

/** One-off check that the bot can send a card: sends a single message marked «تجربة:» to the admin chat. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ ok: false }, { status: 401 });
  const url = new URL(req.url);
  const bot = env().TELEGRAM_BOT_TOKEN as string;
  if (url.searchParams.get("whoami")) {
    const me = await fetch(`https://api.telegram.org/bot${bot}/getMe`, { signal: AbortSignal.timeout(8000) }).then((x) => x.json()).catch(() => null);
    return Response.json({ me, publicUsername: process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? null });
  }
  if (url.searchParams.get("updates")) {
    const up = await fetch(`https://api.telegram.org/bot${bot}/getUpdates?limit=20`, { signal: AbortSignal.timeout(8000) }).then((x) => x.json()).catch(() => null);
    const rows = Array.isArray(up?.result)
      ? up.result.map((u: { message?: { chat?: { id?: number; type?: string }; from?: { id?: number; first_name?: string; username?: string }; text?: string } }) => ({
          chatId: u.message?.chat?.id,
          chatType: u.message?.chat?.type,
          fromId: u.message?.from?.id,
          from: u.message?.from?.first_name,
          username: u.message?.from?.username,
          text: (u.message?.text ?? "").slice(0, 40)
        }))
      : [];
    return Response.json({ count: rows.length, rows, error: up?.description ?? null });
  }
  const token = url.searchParams.get("card") || "";
  const chat = url.searchParams.get("chat") || (process.env.ADMIN_TELEGRAM_IDS || "").split(",")[0].trim();
  if (!token || !chat) return Response.json({ ok: false, error: "missing card or chat" }, { status: 400 });
  const card = await getCardByToken(token);
  if (!card) return Response.json({ ok: false, error: "card_not_found" }, { status: 404 });
  const result = await notifyVoterOfCard({ chatId: chat, token, name: card.name, serial: card.serial, testPrefix: "تجربة: " });
  return Response.json({ ok: result.sent, chat, result });
}
