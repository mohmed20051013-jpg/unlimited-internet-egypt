import { prisma } from "@/lib/db/prisma";
import { env, telegramEnabled } from "@/lib/env";
import { hmacHex } from "@/lib/security/tokens";
import { isEgyptianPhone, maskPhone, normalizePhone } from "@/lib/phone";
import { completeChallenge, getChallenge } from "@/lib/services/phone-challenge";
import { logSecurityEvent } from "@/lib/security/events";
import { getCardImage } from "@/lib/services/card-image-store";
import { verifyUrl } from "@/lib/services/cards";
import { cacheSet } from "@/lib/cache/redis";

export const dynamic = "force-dynamic";

/**
 * Telegram bot webhook.
 *
 * Two jobs: answer `/start ph_<token>` with a single "شارك رقمي" button, and handle the contact
 * the person shares. Only the account's own number counts (`contact.user_id === from.id`), it must
 * be a +20 number, and only its HMAC is stored. The webhook is authenticated with Telegram's
 * secret-token header, so nobody else can post updates here.
 */

async function send(token: string, chatId: number, text: string, keyboard?: unknown) {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      ...(keyboard ? { reply_markup: keyboard } : {}),
      disable_web_page_preview: true
    }),
    signal: AbortSignal.timeout(8000)
  }).catch(() => undefined);
}

const contactKeyboard = {
  keyboard: [[{ text: "شارك رقمي", request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true
};

export async function POST(req: Request) {
  if (!telegramEnabled()) return Response.json({ ok: false }, { status: 404 });
  const secret = env().TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    await logSecurityEvent({ type: "TELEGRAM_WEBHOOK_REJECTED", severity: "WARN", path: "/api/telegram/webhook" });
    return Response.json({ ok: false }, { status: 401 });
  }

  const update = (await req.json().catch(() => null)) as
    | {
        message?: {
          chat?: { id?: number };
          from?: { id?: number; username?: string; first_name?: string };
          text?: string;
          contact?: { phone_number?: string; user_id?: number };
        };
      }
    | null;
  const msg = update?.message;
  const chatId = msg?.chat?.id;
  const fromId = msg?.from?.id;
  const token = env().TELEGRAM_BOT_TOKEN as string;
  if (!msg || !chatId) return Response.json({ ok: true });

  // Diagnostic only (readable from the cron test route with ?last=1): the last account that talked
  // to the bot, so a "chat not found" can be traced to a different Telegram account. No phone, no name.
  await cacheSet(
    "uim:tg:last",
    { chatId, fromId: fromId ?? null, username: msg.from?.username ?? null, text: (msg.text ?? "").slice(0, 40), at: new Date().toISOString() },
    6 * 3600
  );

  // /start ph_<token>
  const start = /^\/start(?:@\w+)?\s+ph_([A-Za-z0-9_-]{32})/.exec(msg.text || "");
  if (start) {
    const challenge = await getChallenge(start[1]);
    if (!challenge || challenge.status !== "PENDING") {
      await send(token, chatId, "انتهت صلاحية هذا الرابط. ارجع إلى صفحة الاستطلاع واضغط «شارك رقمي» من جديد.");
      return Response.json({ ok: true });
    }
    await prisma.phoneChallenge.update({ where: { token: start[1] }, data: { telegramId: String(fromId ?? "") } });
    await send(
      token,
      chatId,
      "أهلاً بك. لو رقمك مصري، اضغط الزر تحت لمشاركته معنا للتحقق فقط. لن نحتفظ بالرقم نفسه.",
      contactKeyboard
    );
    return Response.json({ ok: true });
  }

  // /start (the "start the bot" link on the card page). Opens the chat, and sends the card right
  // away when this Telegram account already has a participation.
  if (/^\/start/.test((msg.text || "").trim())) {
    const vote = await prisma.vote.findFirst({
      where: { telegramId: String(fromId ?? "") },
      select: { id: true, serial: true, displayName: true }
    });
    const card = vote ? await prisma.publicCard.findUnique({ where: { voteId: vote.id }, select: { publicToken: true } }) : null;
    const cardToken = card?.publicToken ?? null;
    if (!cardToken) {
      await send(token, chatId, "أهلاً بك في بوت استطلاع «إنترنت غير محدود في مصر». بعد ما تشارك في الاستطلاع، بطاقتك توصلك هنا تلقائياً.");
      return Response.json({ ok: true });
    }
    const image = await getCardImage(cardToken);
    const link = verifyUrl(cardToken);
    const text = `أهلاً بك من جديد${vote?.displayName ? " يا " + vote.displayName : ""} 🎉\nدي بطاقتك: ${link}`;
    if (image) {
      const form = new FormData();
      form.append("chat_id", String(chatId));
      form.append("photo", `${env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/api/cards/${cardToken}/image`);
      form.append("caption", text);
      const ok = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: form, signal: AbortSignal.timeout(10000) })
        .then((r) => r.json())
        .catch(() => null);
      if (ok?.ok) return Response.json({ ok: true, sent: "card", delivered: true });
    }
    await send(token, chatId, text);
    return Response.json({ ok: true, sent: "text" });
  }

  // Contact shared
  if (msg.contact) {
    const challengeToken = await prisma.phoneChallenge.findFirst({
      where: { telegramId: String(fromId ?? ""), status: "PENDING", expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" }
    });
    const pending = challengeToken ?? null;

    // Only the sender's own number is accepted: a forwarded contact card is not proof.
    if (msg.contact.user_id && fromId && msg.contact.user_id !== fromId) {
      await send(token, chatId, "من فضلك استخدم زر «شارك رقمي» لمشاركة رقمك أنت.");
      return Response.json({ ok: true });
    }

    const e164 = normalizePhone(msg.contact.phone_number);
    const egyptian = isEgyptianPhone(e164);

    if (!pending) {
      await send(token, chatId, egyptian ? "الرقم مصري، لكن لا توجد عملية تحقق مفتوحة. ارجع إلى صفحة الاستطلاع واضغط «شارك رقمي»." : "التصويت مخصص لأهل مصر برقم مصري. شكراً لاهتمامك.");
      return Response.json({ ok: true });
    }

    await completeChallenge(pending.token, { ok: egyptian, phoneE164: e164, telegramId: String(fromId ?? "") });
    if (egyptian && e164) {
      await send(token, chatId, `تم التحقق من الرقم ${maskPhone(e164)}. ارجع إلى صفحة الاستطلاع وأكمل مشاركتك.`);
      await logSecurityEvent({ type: "PHONE_VERIFIED", severity: "INFO", detail: { via: "telegram_contact" } });
    } else {
      await send(token, chatId, "الرقم ليس مصرياً، والتصويت مخصص لأهل مصر. شكراً لتفهّمك.");
      await logSecurityEvent({ type: "PHONE_REJECTED", severity: "INFO", detail: { via: "telegram_contact" } });
    }
    return Response.json({ ok: true });
  }

  return Response.json({ ok: true });
}
