import { ImageResponse } from "next/og";
import { getCardByToken, qrDataUrl, stanceLine } from "@/lib/services/cards";
import { env } from "@/lib/env";
import { HASHTAG, SITE_NAME } from "@/lib/constants";
import { CardImage } from "@/components/cards/CardImage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The card as a PNG, so the Telegram bot can send the voter their card image. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params;
    const card = await getCardByToken(token);
    if (!card) return new Response("not found", { status: 404 });

    const base = env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
    const fontRes = await fetch(`${base}/fonts/NotoKufiArabic-Bold.ttf`, { cache: "force-cache" }).catch(() => null);
    const font = fontRes?.ok ? await fontRes.arrayBuffer() : null;
    const qr = await qrDataUrl(card.token);
    const date = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "long", timeZone: "Africa/Cairo" }).format(card.createdAt);

    const tree = CardImage({
      name: card.name || "مشاركة بدون اسم",
      governorate: card.governorateAr,
      serial: card.serial,
      stance: stanceLine(card.stance),
      date,
      qr,
      hashtag: HASHTAG,
      siteName: SITE_NAME,
      fontFamily: font ? "Kufi" : "sans-serif"
    });
    return new ImageResponse(tree, {
      width: 720,
      height: 960,
      fonts: font ? [{ name: "Kufi", data: font, style: "normal", weight: 700 }] : []
    });
  } catch (err) {
    console.error("[card-image]", (err as Error).message);
    return new Response(`image error: ${(err as Error).message}`.slice(0, 300), { status: 500 });
  }
}
