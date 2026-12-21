import Link from "next/link";
import { PROBLEM_LABELS, STANCE_LABELS, type ProblemKey, type StanceKey } from "@/lib/constants";
import type { ExistingVoteForVisitor } from "@/lib/services/vote";

const fmtDate = (d: Date) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(d);

/** What a visitor sees when the server already has their participation: no second form, no button to press. */
export function AlreadyVoted({ vote }: { vote: ExistingVoteForVisitor }) {
  return (
    <div className="card mx-auto max-w-xl card-pad text-center">
      <span className="badge-success mx-auto inline-flex items-center gap-2">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
          <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        صوتك مسجّل
      </span>
      <h2 className="h3 mt-4">مشاركتك محفوظة بالفعل</h2>
      <p className="mt-2 text-[14px] leading-7 text-ink-muted">
        سجّلنا مشاركتك رقم <span className="tnum font-semibold text-ink" dir="ltr">#{vote.serial.toLocaleString("en-US")}</span> بتاريخ {fmtDate(vote.createdAt)}. لا يمكن المشاركة مرتين من نفس الجهاز أو نفس حساب تيليجرام.
      </p>
      <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-start text-[14px]">
        <dt className="text-ink-faint">المحافظة</dt>
        <dd className="text-ink">{vote.governorateAr}</dd>
        <dt className="text-ink-faint">المشاكل</dt>
        <dd className="text-ink">
          {vote.problems.length ? vote.problems.map((k) => PROBLEM_LABELS[k as ProblemKey] ?? k).join(" · ") : "—"}
        </dd>
        <dt className="text-ink-faint">موقفك</dt>
        <dd className="text-ink">{STANCE_LABELS[vote.stance as StanceKey] ?? vote.stance}</dd>
      </dl>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link href={`/card/${vote.cardToken}`} className="btn-primary">عرض بطاقتك</Link>
        <Link href="/statistics" className="btn-secondary">الإحصائيات</Link>
      </div>
      <p className="mt-5 text-[12px] leading-6 text-ink-faint">
        تريد حذف مشاركتك؟ أرسل رابط بطاقتك إلى قناة التواصل المذكورة في سياسة الخصوصية.
      </p>
    </div>
  );
}
