"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "../ui/Modal";
import { ActionDialog } from "./ActionDialog";
import { apiFetch } from "@/lib/client/api";
import { Badge, StatusMessage } from "../ui/Feedback";
import { PROBLEM_LABELS, RENEWAL_LABELS, STANCE_LABELS, STATUS_LABELS, STATUS_TONE, type ProblemKey, type RenewalKey, type StanceKey, type StatusKey } from "@/lib/constants";

type Detail = {
  vote: {
    id: string;
    serial: number;
    status: StatusKey;
    createdAt: string;
    governorate: string;
    category: string;
    problems: ProblemKey[];
    renewals: RenewalKey;
    stance: StanceKey;
    displayName: string | null;
    showNameInGallery: boolean;
    consentVersion: string;
    riskScore: number;
    riskFlags: string[];
    rejectReason: string | null;
    reviewedAt: string | null;
    reviewedBy: string | null;
    cardToken: string | null;
    verifications: { method: string; result: string; detail: string | null; createdAt: string }[];
  };
  actions: { id: number; action: string; admin: string | null; meta: unknown; createdAt: string }[];
};

const fmtDate = (iso: string) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(iso));

export function ParticipationDetail({ id, open, onClose, canReview }: { id: string | null; open: boolean; onClose: () => void; canReview: boolean }) {
  const router = useRouter();
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<"approve" | "reject" | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setData(null);
    setError(null);
    const r = await apiFetch<Detail>(`/api/admin/participations/${id}`);
    if (r.ok) setData(r.data);
    else setError(r.message);
  }, [id]);

  useEffect(() => {
    if (open && id) void load();
  }, [open, id, load]);

  const v = data?.vote;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={v ? `مشاركة #${v.serial.toLocaleString("en-US")}` : "تفاصيل المشاركة"}
        description={v ? `سُجّلت في ${fmtDate(v.createdAt)}` : undefined}
        size="lg"
        footer={
          canReview && v ? (
            <>
              <button type="button" className="btn-ghost" onClick={onClose}>إغلاق</button>
              {v.status === "UNDER_REVIEW" && (
                <button type="button" className="btn-primary" onClick={() => setAction("approve")}>قبول المشاركة</button>
              )}
              {v.status !== "REJECTED" && (
                <button type="button" className="btn-danger" onClick={() => setAction("reject")}>رفض المشاركة</button>
              )}
            </>
          ) : (
            <button type="button" className="btn-ghost" onClick={onClose}>إغلاق</button>
          )
        }
      >
        {error && <StatusMessage tone="error">{error}</StatusMessage>}
        {!data && !error && <p className="py-6 text-center text-[13px] text-ink-muted">جارٍ التحميل…</p>}
        {v && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONE[v.status]}>{STATUS_LABELS[v.status]}</Badge>
              <Badge tone={v.riskScore >= 50 ? "danger" : "neutral"}>درجة المخاطر: {v.riskScore}</Badge>
              {v.riskFlags.length > 0 && <span className="text-[11px] text-ink-faint" dir="ltr">{v.riskFlags.join(", ")}</span>}
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-[13px] sm:grid-cols-2">
              {[
                ["المحافظة", v.governorate],
                ["الفئة", v.category],
                ["المشاكل", v.problems.map((k) => PROBLEM_LABELS[k]).join(" · ")],
                ["مرات التجديد", RENEWAL_LABELS[v.renewals]],
                ["الموقف", STANCE_LABELS[v.stance]],
                ["الاسم المعروض", v.displayName ? `${v.displayName}${v.showNameInGallery ? " (معروض علناً)" : " (غير معروض)"}` : "بدون اسم"],
                ["إصدار الموافقة", v.consentVersion],
                ["آخر مراجعة", v.reviewedAt ? `${fmtDate(v.reviewedAt)} — ${v.reviewedBy ?? "—"}` : "لم تُراجع"]
              ].map(([k, val]) => (
                <div key={k} className="flex flex-col gap-0.5">
                  <dt className="text-ink-faint">{k}</dt>
                  <dd className="text-ink">{val}</dd>
                </div>
              ))}
            </dl>

            {v.rejectReason && <StatusMessage tone="error">سبب الرفض: {v.rejectReason}</StatusMessage>}

            <section>
              <h3 className="mb-2 text-[13px] font-semibold text-ink">مستويات التحقق</h3>
              {v.verifications.length === 0 ? (
                <p className="text-[12px] text-ink-faint">لا توجد محاولات تحقق مسجّلة.</p>
              ) : (
                <ul className="divide-y divide-white/5 overflow-hidden rounded-lg border border-subtle text-[12px]">
                  {v.verifications.map((x, i) => (
                    <li key={i} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <span className="text-ink-muted">{x.method === "TURNSTILE" ? "فحص مكافحة الروبوتات" : "رمز هاتف"}</span>
                      <span className={x.result === "PASSED" ? "text-success" : "text-danger"}>{x.result === "PASSED" ? "ناجح" : "فاشل"}</span>
                      <span className="text-ink-faint" dir="ltr">{fmtDate(x.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3 className="mb-2 text-[13px] font-semibold text-ink">سجل الإجراءات الإدارية</h3>
              {data.actions.length === 0 ? (
                <p className="text-[12px] text-ink-faint">لا إجراءات إدارية على هذه المشاركة.</p>
              ) : (
                <ul className="space-y-1.5 text-[12px]">
                  {data.actions.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-subtle px-3 py-2">
                      <span className="font-medium text-ink">{a.action}</span>
                      <span className="text-ink-muted" dir="ltr">{a.admin ?? "—"}</span>
                      <span className="text-ink-faint" dir="ltr">{fmtDate(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {v.cardToken && (
              <p className="text-[11px] text-ink-faint">
                رابط التحقق العام: <a className="btn-link" href={`/verify/${v.cardToken}`} target="_blank" rel="noopener">/verify/{v.cardToken.slice(0, 8)}…</a>
              </p>
            )}
          </div>
        )}
      </Modal>

      <ActionDialog
        open={action === "approve"}
        onClose={() => setAction(null)}
        title="قبول المشاركة"
        description="تُصبح المشاركة محتسبة في الإحصائيات العامة فوراً، ويُسجَّل القرار باسمك."
        confirmLabel="قبول"
        onSubmit={async ({ totp }) => {
          if (!id) return { ok: false, message: "معرّف مفقود" };
          const r = await apiFetch(`/api/admin/participations/${id}`, { method: "PATCH", json: { action: "approve", totp } });
          return r.ok ? { ok: true } : { ok: false, message: r.message };
        }}
        onDone={() => {
          void load();
          router.refresh();
        }}
      />

      <ActionDialog
        open={action === "reject"}
        onClose={() => setAction(null)}
        title="رفض المشاركة"
        description="الرفض يستبعد المشاركة من كل الأرقام المنشورة. السبب داخلي ولا يُعرض للعامة."
        confirmLabel="رفض"
        danger
        reason={{ label: "سبب الرفض", placeholder: "مثال: محتوى مكرر من نفس الجهاز", minLength: 3 }}
        onSubmit={async ({ totp, reason }) => {
          if (!id) return { ok: false, message: "معرّف مفقود" };
          const r = await apiFetch(`/api/admin/participations/${id}`, { method: "PATCH", json: { action: "reject", reason, totp } });
          return r.ok ? { ok: true } : { ok: false, message: r.message };
        }}
        onDone={() => {
          void load();
          router.refresh();
        }}
      />
    </>
  );
}

export function DetailButton({ id, serial, canReview }: { id: string; serial: number; canReview: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn-secondary btn-sm !min-h-8 !px-2.5" onClick={() => setOpen(true)} aria-label={`تفاصيل المشاركة ${serial}`}>
        تفاصيل
      </button>
      <ParticipationDetail id={id} open={open} onClose={() => setOpen(false)} canReview={canReview} />
    </>
  );
}
