import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCardByToken } from "@/lib/services/cards";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const card = await getCardByToken(token);
  const base = { title: "التحقق من بطاقة مشاركة", robots: { index: false, follow: false } } as const;
  if (!card || card.status === "REJECTED") return base;
  return {
    ...base,
    openGraph: { title: "بطاقة مشاركة في استطلاع «إنترنت غير محدود في مصر»", images: [{ url: `/api/og/${token}?v=2`, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", images: [`/api/og/${token}?v=2`] }
  };
}

/** Public verification page. Shows the participation record only: no personal data beyond what the participant consented to. */
export default async function VerifyPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const card = await getCardByToken(token);
  const valid = !!card && card.status !== "REJECTED";
  // An unknown token is a real 404, not a 200 page that says "not found".
  if (!valid) notFound();
  const date = card ? new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "long", timeZone: "Africa/Cairo" }).format(card.createdAt) : "";

  return (
    <section className="container-page max-w-xl py-12 sm:py-16">
      <div className="card card-pad text-center">
        {valid && card ? (
          <>
            <span className="badge-teal mx-auto">سجل صحيح</span>
            <h1 className="h2 mt-3">سجل المشاركة موجود</h1>
            <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-start text-[14px]">
              <dt className="text-ink-faint">رقم المشاركة</dt>
              <dd className="tnum text-ink" dir="ltr">#{card.serial.toLocaleString("en-US")}</dd>
              <dt className="text-ink-faint">مستوى التوثيق</dt>
              <dd className="text-ink">{card.telegramVerified ? "موثّقة عبر تيليجرام" : "غير موثّقة"}</dd>
              {card.telegramVerified && (
                <>
                  <dt className="text-ink-faint">تيليجرام</dt>
                  <dd className="text-teal-200">موثّق بحساب تيليجرام</dd>
                </>
              )}
              <dt className="text-ink-faint">تاريخ المشاركة</dt>
              <dd className="text-ink">{date}</dd>
              {card.showName && (
                <>
                  <dt className="text-ink-faint">المحافظة</dt>
                  <dd className="text-ink">{card.governorateAr}</dd>
                </>
              )}
            </dl>
            <p className="mt-6 text-[11px] leading-5 text-ink-faint">
              هذه الصفحة تثبت وجود سجل مشاركة بهذا الرقم فقط، ولا تثبت هوية صاحب البطاقة.
            </p>
          </>
        ) : (
          <>
            <h1 className="h2 text-danger">بطاقة غير صالحة</h1>
            <p className="mt-3 text-[14px] text-ink-muted">لم نعثر على سجل مشاركة مطابق لهذا الرمز.</p>
            <a href="/vote" className="btn-secondary mt-6">شارك في الاستطلاع</a>
          </>
        )}
      </div>
    </section>
  );
}
