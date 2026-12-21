import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getCardByToken } from "@/lib/services/cards";
import { getCardImage, notifiedKey } from "@/lib/services/card-image-store";
import { notifyVoterOfCard } from "@/lib/services/telegram-notify";
import { cacheGet, cacheSet } from "@/lib/cache/redis";
import { assertSameOrigin, apiError, limitOr429 } from "@/lib/security/request";

export const dynamic = "force-dynamic";

/** Asks the bot to send this voter their card, once, after the browser stored the image. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const limited = await limitOr429(req, "api");
  if (limited) return limited;

  const { token } = await params;
  const card = await getCardByToken(token);
  if (!card) return apiError("not_found", "البطاقة غير موجودة", 404);
  const row = await prisma.publicCard.findUnique({ where: { publicToken: token }, select: { vote: { select: { telegramId: true } } } });
  const vote = row?.vote ?? null;
  if (!vote?.telegramId) return NextResponse.json({ ok: false, reason: "no_telegram" });
  if (await cacheGet(notifiedKey(token))) return NextResponse.json({ ok: true, reason: "already" });
  if (!(await getCardImage(token))) return NextResponse.json({ ok: false, reason: "no_image" });

  const result = await notifyVoterOfCard({ chatId: vote.telegramId, token, name: card.name, serial: card.serial });
  if (result.sent) await cacheSet(notifiedKey(token), 1, 60 * 60 * 24 * 30);
  return NextResponse.json({ ok: result.sent, result });
}
