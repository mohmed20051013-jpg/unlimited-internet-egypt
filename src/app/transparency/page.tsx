import type { Metadata } from "next";
import Link from "next/link";
import { BuildStamp } from "@/components/layout/BuildStamp";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "ما نسجّله وما لا نسجّله", description: "قائمة قصيرة بلغة بسيطة: البيانات التي يحفظها الموقع عند المشاركة، وما لا يحفظه أبداً.", path: "/transparency" });
const RECORDED = [
  ["إجاباتك في الاستطلاع", "المحافظة، الفئة، أبرز مشكلة، عدد مرات التجديد، وموقفك."],
  ["الاسم (اختياري)", "لو كتبته، ولا يظهر علناً إلا لو وافقت على ذلك في خطوة منفصلة."],
  ["معرّف متصفح مستعار", "قيمة عشوائية في ملف تعريف ارتباط، نحفظها كتجزئة فقط لمنع التصويت المتكرر."],
  ["حساب تيليجرام (اختياري)", "معرّف الحساب الرقمي فقط، لو اخترت الدخول بتيليجرام."],
  ["إثبات رقم مصري (لو كنت خارج مصر)", "نتيجة التحقق فقط، وبصمة مشفّرة للرقم. الرقم نفسه لا يُحفظ."]
];

const NOT_RECORDED = [
  ["عنوان IP الخام", "لا نحفظه. نستخدم معرّفاً مستعاراً قصير العمر للحد من الطلبات."],
  ["البريد الإلكتروني أو العنوان", "لا نطلبهما في أي خطوة."],
  ["رقم هاتفك", "لا نحفظه حتى لو شاركته للتحقق؛ نخزّن بصمة مشفّرة فقط."],
  ["بصمة جهاز أو تتبّع إعلاني", "لا يوجد أي سكربت تحليلات أو إعلانات على الموقع."],
  ["بيانات دفع", "الموقع لا يطلب أي دفع."]
];

export default function Transparency() {
  return (
    <article className="container-page max-w-2xl py-10 sm:py-14">
      <p className="eyebrow">الشفافية</p>
      <h1 className="h1 mt-2 !text-[1.6rem] sm:!text-3xl">ما نسجّله وما لا نسجّله</h1>
      <p className="mt-3 text-[15px] leading-7 text-ink-muted">
        بلغة بسيطة، من غير مصطلحات. نفس المعلومات موجودة بالتفصيل في{" "}
        <Link href="/privacy" className="btn-link">سياسة الخصوصية</Link>.
      </p>

      <section className="mt-7" aria-labelledby="yes">
        <h2 id="yes" className="text-sm font-semibold text-ink">ما نحفظه عند المشاركة</h2>
        <ul className="mt-3 divide-y divide-white/5 overflow-hidden rounded-xl border border-subtle">
          {RECORDED.map(([title, body]) => (
            <li key={title} className="px-4 py-3">
              <p className="text-[13px] font-semibold text-ink">{title}</p>
              <p className="mt-0.5 text-[12px] leading-6 text-ink-muted">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-7" aria-labelledby="no">
        <h2 id="no" className="text-sm font-semibold text-ink">ما لا نحفظه أبداً</h2>
        <ul className="mt-3 divide-y divide-white/5 overflow-hidden rounded-xl border border-subtle">
          {NOT_RECORDED.map(([title, body]) => (
            <li key={title} className="px-4 py-3">
              <p className="text-[13px] font-semibold text-ink">{title}</p>
              <p className="mt-0.5 text-[12px] leading-6 text-ink-muted">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="card card-pad mt-7">
        <h2 className="text-sm font-semibold text-ink">كيف تتحقق بنفسك</h2>
        <p className="mt-2 text-[13px] leading-7 text-ink-muted">
          الكود المصدري منشور. يمكنك مطابقة النسخة التي تعمل الآن مع آخر تعديل في المستودع:
        </p>
        <BuildStamp className="mt-1" />
      </section>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/about" className="btn-secondary btn-sm">عن الاستطلاع والمنهجية</Link>
        <Link href="/privacy" className="btn-ghost btn-sm">سياسة الخصوصية</Link>
      </div>
    </article>
  );
}
