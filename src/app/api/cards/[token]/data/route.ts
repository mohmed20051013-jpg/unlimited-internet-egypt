import { getCardByToken, qrDataUrl, stanceLine, verifyUrl } from "@/lib/services/cards";
import { otpEnabled } from "@/lib/env";
import { apiError, json } from "@/lib/security/request";

export const dynamic = "force-dynamic";

/** Everything the card component needs, so the vote page can show the card without a reload. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const card = await getCardByToken(token);
  if (!card || card.status === "REJECTED") return apiError("not_found", "البطاقة غير موجودة", 404);
  const qr = await qrDataUrl(card.token);
  const date = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "long", timeZone: "Africa/Cairo" }).format(card.createdAt);
  return json({
    card: {
      name: card.name || "مشاركة بدون اسم",
      governorate: card.governorateAr,
      serial: card.serial,
      stanceText: stanceLine(card.stance),
      status: card.status,
      dateText: date,
      qrDataUrl: qr,
      telegramVerified: card.telegramVerified
    },
    shareUrl: verifyUrl(card.token),
    canVerifyPhone: otpEnabled(),
    verified: card.status === "VERIFIED",
    shared: !!card.sharedAt
  });
}
