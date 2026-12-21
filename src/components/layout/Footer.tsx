import Link from "next/link";
import { HASHTAG, SITE_NAME } from "@/lib/constants";
import { contactEmail } from "@/lib/site";

export function Footer() {
  const email = contactEmail();
  return (
    <footer className="mt-16 border-t border-subtle bg-navy-950/60">
      <div className="container-page grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3 sm:col-span-2">
          <p className="font-display text-base font-bold text-ink">{SITE_NAME}</p>
          <p className="max-w-md text-sm leading-7 text-ink-muted">
            استطلاع مفتوح للمشاركة الذاتية. الأرقام تعبّر عن من شاركوا فعلاً، وليست عيّنة عشوائية تمثّل كل مستخدمي الإنترنت في مصر.
          </p>
          <p className="text-sm font-semibold text-teal-300">{HASHTAG}</p>
        </div>
        <nav aria-label="روابط الموقع" className="text-sm">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-faint">الموقع</p>
          <ul className="space-y-2">
            {[
              { href: "/vote", label: "شارك في الاستطلاع" },
              { href: "/statistics", label: "الإحصائيات" },
              { href: "/participants", label: "معرض المشاركين" },
              { href: "/about", label: "عن الاستطلاع والمنهجية" }
            ].map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="text-ink-muted hover:text-ink">{l.label}</Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="text-sm">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-faint">الخصوصية والتواصل</p>
          <ul className="space-y-2">
            <li><Link href="/privacy" className="text-ink-muted hover:text-ink">سياسة الخصوصية</Link></li>
            <li><Link href="/terms" className="text-ink-muted hover:text-ink">شروط الاستخدام</Link></li>
            <li>
              <a href="https://github.com/mohmed20051013-jpg/unlimited-internet-egypt" className="text-ink-muted hover:text-ink" target="_blank" rel="noopener">
                الكود المصدري
              </a>
            </li>
            <li>
              <Link href="/transparency" className="text-ink-muted hover:text-ink">ما نسجّله وما لا نسجّله</Link>
            </li>
            <li>
              {email ? (
                <a href={`mailto:${email}`} className="text-ink-muted hover:text-ink" dir="ltr">{email}</a>
              ) : (
                <span className="text-ink-faint">بريد التواصل قيد التجهيز قبل الإطلاق</span>
              )}
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-subtle">
        <div className="container-page flex flex-col gap-2 py-4 text-xs text-ink-faint sm:flex-row sm:items-center sm:justify-between">
          <p>مبادرة مواطنة مستقلة. لا تبيع البيانات ولا تعرض إعلانات.</p>
          <p>هذه المنصة ليست جهة حكومية ولا تنطق باسم أي جهة رسمية.</p>
        </div>
      </div>
    </footer>
  );
}
