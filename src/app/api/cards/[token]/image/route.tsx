import { ImageResponse } from "next/og";
import { getCardByToken, qrDataUrl, stanceLine } from "@/lib/services/cards";
import { env } from "@/lib/env";
import { HASHTAG, SITE_NAME } from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The card as a PNG, so the Telegram bot can send the voter their card image. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    return await build(params);
  } catch (err) {
    console.error("[card-image]", (err as Error).message);
    return new Response(`image error: ${(err as Error).message}`.slice(0, 300), { status: 500 });
  }
}

async function build(params: Promise<{ token: string }>) {
  const { token } = await params;
  const card = await getCardByToken(token);
  if (!card) return new Response("not found", { status: 404 });

  const base = env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const fontRes = await fetch(`${base}/fonts/NotoKufiArabic-Bold.ttf`, { cache: "force-cache" }).catch(() => null);
  const font = fontRes?.ok ? await fontRes.arrayBuffer() : null;
  const qr = await qrDataUrl(card.token);
  const date = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "long", timeZone: "Africa/Cairo" }).format(card.createdAt);
  const label = (t: string) => <span style={{ color: "#2DD4BF" }}>{t} </span>;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(160deg, #0C1B2E 0%, #081221 62%, #060E1A 100%)",
          padding: 56,
          direction: "rtl",
          fontFamily: font ? "Kufi" : "sans-serif",
          color: "#F5F8FB"
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 30, color: "#C9A54A", marginBottom: 8 }}>{SITE_NAME}</div>
          <div style={{ fontSize: 22, color: "rgba(245,248,251,.7)" }}>بطاقة مشاركة</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 34, lineHeight: 1.9 }}>
          <div style={{ display: "flex", flexDirection: "row" }}>{label("الاسم:")}{card.name || "مشاركة بدون اسم"}</div>
          <div style={{ display: "flex", flexDirection: "row" }}>{label("المحافظة:")}{card.governorateAr}</div>
          <div style={{ display: "flex", flexDirection: "row" }}>{label("الترتيب:")}{card.serial === null ? "—" : `#${card.serial}`}</div>
          <div style={{ display: "flex", flexDirection: "row" }}>{label("الحالة:")}{stanceLine(card.stance)}</div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
          <img src={qr} width={260} height={260} style={{ background: "#fff", borderRadius: 8 }} />
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", fontSize: 24 }}>
            <div style={{ color: "rgba(245,248,251,.8)" }}>{date}</div>
            <div style={{ color: "#2DD4BF", marginTop: 8 }}>{HASHTAG}</div>
          </div>
        </div>
      </div>
    ),
    { width: 720, height: 960, fonts: font ? [{ name: "Kufi", data: font, style: "normal", weight: 700 }] : [] }
  );
}
