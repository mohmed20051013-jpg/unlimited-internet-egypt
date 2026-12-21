import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CardActions } from "@/components/cards/CardActions";
import { getCardByToken, qrDataUrl, stanceLine, verifyUrl } from "@/lib/services/cards";
import { otpEnabled } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "بطاقة المشاركة", robots: { index: false, follow: false } };

export default async function CardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const card = await getCardByToken(token);
  if (!card || card.status === "REJECTED") notFound();
  const qr = await qrDataUrl(card.token);
  const date = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "long", timeZone: "Africa/Cairo" }).format(card.createdAt);
  return (
    <section className="container-page max-w-3xl py-10 sm:py-14">
      <div className="mb-8 text-center">
        <span className="badge-success mx-auto">تم استلام مشاركتك</span>
        <h1 className="h2 mt-3">شكراً لمشاركتك</h1>
        <p className="mt-2 text-[14px] leading-7 text-ink-muted">هذه بطاقتك الرقمية. احفظها وشاركها مع من يهمه الأمر.</p>
      </div>
      <CardActions
        token={card.token}
        shareUrl={verifyUrl(card.token)}
        canVerifyPhone={otpEnabled()}
        verified={card.status === "VERIFIED"}
        shared={!!card.sharedAt}
        card={{ name: card.name || "مشاركة بدون اسم", governorate: card.governorateAr, serial: card.serial, stanceText: stanceLine(card.stance), status: card.status, dateText: date, qrDataUrl: qr, telegramVerified: card.telegramVerified }}
      />
    </section>
  );
}
