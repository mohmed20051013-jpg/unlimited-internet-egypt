import Link from "next/link";
import { LiveCounter } from "@/components/home/LiveCounter";
import { ScaledCard } from "@/components/cards/ScaledCard";
import { getGrowth, getStats } from "@/lib/services/stats";
import { HASHTAG } from "@/lib/constants";

export const dynamic = "force-dynamic";

const STEPS = [
  { title: "أجب عن 5 أسئلة", body: "المحافظة، الفئة، أبرز مشكلة، عدد مرات التجديد، وموقفك من إلغاء الباقات المحدودة." },
  { title: "راجع وأرسل", body: "ترى ملخّص إجاباتك قبل الإرسال، ويمكنك الرجوع وتعديل أي إجابة." },
  { title: "خذ بطاقتك", body: "تحصل على بطاقة مشاركة برقم تسلسلي ورمز تحقق، ويمكنك مشاركتها أو تحميلها كصورة." }
];

const FACTS = [
  { title: "لا اسم مطلوب", body: "الاسم اختياري بالكامل، ولا يظهر علناً إلا بموافقة صريحة منفصلة." },
  { title: "لا رقم هاتف مطلوب", body: "التوثيق بتيليجرام خطوة اختيارية لمن يريد مستوى توثيق أعلى، وحساب واحد = مشاركة واحدة." },
  { title: "مشاركة واحدة لكل متصفح", body: "نستخدم معرّفاً عشوائياً في ملف تعريف الارتباط، محوَّلاً بدالة تجزئة، لمنع التكرار." }
];

export default async function Home() {
  let totals = { counted: 0, telegramVerified: 0 };
  let last24h = 0;
  let changePct: number | null = null;
  try {
    const [s, g] = await Promise.all([getStats("all"), getGrowth()]);
    totals = { counted: s.totals.counted, telegramVerified: s.totals.telegramVerified };
    last24h = g.last24h;
    changePct = g.changePct;
  } catch (e) {
    console.error("[home] stats unavailable", (e as Error).message);
  }

  return (
    <>
      {/* Hero */}
      <section className="container-page grid items-center gap-10 pb-8 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_minmax(340px,480px)] lg:gap-14 lg:pb-14 lg:pt-20">
        <div className="min-w-0 max-w-full">
          <p className="eyebrow">{HASHTAG}</p>
          <h1 className="h1 mt-3">نحو باقات إنترنت تلبي احتياجات المستخدمين في مصر</h1>
          <p className="lead mt-5 max-w-xl">
            نستطلع آراء وتجارب مستخدمي الإنترنت في مصر حول ساعات الباقات الحالية ومعدلات الاستهلاك الشهري وتكلفة الباقات الإضافية، لتكوين مؤشر إحصائي يعكس احتياجات السوق. كل مشاركة تُضاف إلى سجل عام يمكن التحقق منه.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link href="/vote" className="btn-primary w-full sm:w-auto">شارك في الاستطلاع</Link>
            <Link href="/statistics" className="btn-secondary w-full sm:w-auto">شاهد الأرقام</Link>
          </div>
          <div className="mt-8">
            <LiveCounter initial={totals} last24h={last24h} />
            <p className="mt-3 text-[13px] leading-6 text-ink-faint">
              {changePct === null
                ? "مؤشر النمو يظهر بعد اكتمال أول 48 ساعة من المشاركات."
                : `نمو المشاركة خلال 24 ساعة مقارنة بالـ24 ساعة السابقة: ${changePct > 0 ? "+" : ""}${changePct}%`}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-col items-center gap-3">
          <div className="w-full" style={{ maxWidth: 480 }}>
            <ScaledCard
              card={{
                name: "اسم المشارك",
                governorate: "المحافظة",
                serial: null,
                stanceText: "مشارك في الاستطلاع",
                status: "SAMPLE",
                dateText: "نموذج توضيحي"
              }}
              max={480}
            />
          </div>
          <p className="text-xs text-ink-faint">هكذا ستبدو بطاقتك بعد المشاركة (نموذج توضيحي)</p>
        </div>
      </section>

      {/* Facts strip */}
      <section className="container-page section pt-4" aria-labelledby="facts">
        <h2 id="facts" className="sr-only">ما يميّز هذه المشاركة</h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {FACTS.map((f) => (
            <li key={f.title} className="card card-pad">
              <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-teal-400" />
                {f.title}
              </p>
              <p className="mt-2 text-[13px] leading-6 text-ink-muted">{f.body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section className="container-page section" aria-labelledby="how">
        <div className="max-w-2xl">
          <p className="eyebrow">ثلاث خطوات</p>
          <h2 id="how" className="h2 mt-2">كيف تشارك؟</h2>
          <p className="mt-3 text-[15px] leading-7 text-ink-muted">لا تسجيل ولا حساب. تستغرق المشاركة أقل من دقيقة، ويمكنك مراجعة كل إجابة قبل الإرسال.</p>
        </div>
        <ol className="mt-7 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card card-pad relative">
              <span aria-hidden="true" className="tnum inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500/12 text-sm font-bold text-teal-300">
                {i + 1}
              </span>
              <h3 className="mt-3 text-base font-semibold text-ink">{s.title}</h3>
              <p className="mt-2 text-[13px] leading-6 text-ink-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Transparency */}
      <section className="container-page section" aria-labelledby="transparency">
        <div className="card overflow-hidden">
          <div className="grid gap-0 lg:grid-cols-[1fr_0.85fr]">
            <div className="card-pad lg:p-8">
              <p className="eyebrow">الشفافية</p>
              <h2 id="transparency" className="h2 mt-2">ما تفعله بياناتك وما لا تفعله</h2>
              <ul className="mt-4 space-y-3 text-[15px] leading-7 text-ink-muted">
                <li className="flex gap-2.5"><span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400" />تُعرض النتائج مجمّعة فقط، ولا يُعرض اسمك إلا إذا وافقت على ذلك صراحةً.</li>
                <li className="flex gap-2.5"><span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400" />لا نخزّن عنوان IP الخام ولا نبني بصمة جهاز دائمة.</li>
                <li className="flex gap-2.5"><span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400" />لا نبيع البيانات ولا نستخدمها في إعلانات.</li>
                <li className="flex gap-2.5"><span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-400" />يمكنك طلب حذف مشاركتك برابط بطاقتك.</li>
              </ul>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/privacy" className="btn-secondary btn-sm">سياسة الخصوصية</Link>
                <Link href="/about" className="btn-ghost btn-sm">المنهجية والأسئلة الشائعة</Link>
              </div>
            </div>
            <div className="border-t border-subtle bg-navy-900/50 p-6 lg:border-s lg:border-t-0 lg:p-8">
              <p className="text-sm font-semibold text-ink">قاعدة واحدة مهمة</p>
              <p className="mt-2 text-[13px] leading-7 text-ink-muted">
                هذه ليست نتيجة استطلاع رأي علمي. هي سجل لما قاله من زاروا الموقع واختاروا المشاركة. لذلك نعرض حجم العيّنة بجوار كل نسبة، ولا نصف النتائج بأنها تمثّل كل المصريين.
              </p>
              <p className="mt-4 text-[13px] leading-7 text-ink-muted">
                المشاركات قيد المراجعة والمرفوضة لا تدخل في الأرقام المنشورة.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="container-page pb-16">
        <div className="relative overflow-hidden rounded-2xl border border-teal-500/25 bg-gradient-to-l from-teal-500/12 via-navy-850 to-navy-850 p-6 sm:p-10">
          <div aria-hidden="true" className="pointer-events-none absolute -start-16 -top-16 h-56 w-56 rounded-full bg-teal-500/10 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="h2">شارك بشهادتك في أقل من دقيقة</h2>
              <p className="mt-2 max-w-xl text-[15px] leading-7 text-ink-muted">كل مشاركة تضيف رقماً إلى سجل عام يمكن التحقق منه، وتحمل بطاقة تحمل رقمها التسلسلي.</p>
            </div>
            <Link href="/vote" className="btn-primary w-full shrink-0 sm:w-auto">ابدأ الآن</Link>
          </div>
        </div>
      </section>
    </>
  );
}
