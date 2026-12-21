import { getCardByToken } from "@/lib/services/cards";
import { notifyVoterOfCard } from "@/lib/services/telegram-notify";

export const dynamic = "force-dynamic";

/** One-off check that the bot can send a card: sends a single message marked «تجربة:» to the admin chat. */
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return Response.json({ ok: false }, { status: 401 });
  const url = new URL(req.url);
  const token = url.searchParams.get("card") || "";
  const chat = url.searchParams.get("chat") || (process.env.ADMIN_TELEGRAM_IDS || "").split(",")[0].trim();
  if (!token || !chat) return Response.json({ ok: false, error: "missing card or chat" }, { status: 400 });
  const card = await getCardByToken(token);
  if (!card) return Response.json({ ok: false, error: "card_not_found" }, { status: 404 });
  const result = await notifyVoterOfCard({ chatId: chat, token, name: card.name, serial: card.serial, testPrefix: "تجربة: " });
  return Response.json({ ok: result.sent, chat, result });
}
