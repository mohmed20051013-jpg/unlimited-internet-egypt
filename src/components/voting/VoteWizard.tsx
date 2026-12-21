"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CardActions } from "@/components/cards/CardActions";
import type { MemberCardProps } from "@/components/cards/MemberCard";
import { TurnstileWidget } from "../security/TurnstileWidget";
import { TelegramLogin, telegramIsRequired } from "../auth/TelegramLogin";
import { TelegramStartNotice } from "../auth/TelegramStartNotice";
import { StatusMessage } from "../ui/Feedback";
import { isTwoPartName, TWO_NAME_MESSAGE } from "@/lib/validation/name";
import { PROBLEM_KEYS, PROBLEM_LABELS, RENEWAL_LABELS, STANCE_LABELS, type ProblemKey, type RenewalKey, type StanceKey } from "@/lib/constants";
import { apiFetch } from "@/lib/client/api";

type Opt = { slug: string; nameAr: string };
type Props = { governorates: Opt[]; categories: Opt[] };

const STEPS = ["البيانات الأساسية", "تفاصيل المعاناة", "المراجعة والإرسال"] as const;
const DRAFT_KEY = "uie_draft_v2";

/** Only non-identifying answers are kept. The name, the phone and the Turnstile token are never stored. */
type Draft = { governorate: string; category: string; problems: string[]; renewals: string; stance: string };

function Choice<T extends string>({
  name, value, current, label, onPick, describedBy
}: { name: string; value: T; current: T | ""; label: string; onPick: (v: T) => void; describedBy?: string }) {
  const on = current === value;
  return (
    <label className="choice" data-checked={on}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={on}
        onChange={() => onPick(value)}
        className="choice-input"
        aria-describedby={describedBy}
      />
      <span className="min-w-0 pt-0.5">{label}</span>
    </label>
  );
}

/** A checkbox option for questions that accept more than one answer. */
function MultiChoice<T extends string>({
  name, value, selected, label, onToggle
}: { name: string; value: T; selected: boolean; label: string; onToggle: (v: T) => void }) {
  return (
    <label className="choice" data-checked={selected}>
      <input
        type="checkbox"
        name={name}
        value={value}
        checked={selected}
        onChange={() => onToggle(value)}
        className="choice-input"
      />
      <span className="min-w-0 pt-0.5">{label}</span>
    </label>
  );
}

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null;
  return (
    <p id={id} className="error-text">
      <span aria-hidden="true">•</span>
      {children}
    </p>
  );
}

export function VoteWizard({ governorates, categories }: Props) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [displayName, setDisplayName] = useState("");
  const [governorate, setGovernorate] = useState("");
  const [category, setCategory] = useState("");
  const [problems, setProblems] = useState<ProblemKey[]>([]);
  const [renewals, setRenewals] = useState<RenewalKey | "">("");
  const [stance, setStance] = useState<StanceKey | "">("");
  const [consent, setConsent] = useState(false);
  const [showName, setShowName] = useState(false);
  const [website, setWebsite] = useState("");
  const [ts, setTs] = useState<string | null>(null);
  const [tsReset, setTsReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [progress, setProgress] = useState<"idle" | "sending" | "done">("idle");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [ready, setReady] = useState(false);
  const [telegramConnected, setTelegramConnected] = useState(false);
  /** Set only after the visitor actually tries to submit from outside Egypt. Nothing appears before that. */
  const [cardView, setCardView] = useState<{
    token: string;
    card: MemberCardProps;
    shareUrl: string;
    canVerifyPhone: boolean;
    verified: boolean;
    shared: boolean;
  } | null>(null);
  const [phoneGate, setPhoneGate] = useState<{ state: "idle" | "waiting" | "verified" | "error"; token?: string; deepLink?: string; message?: string } | null>(null);
  const phonePoll = useRef<ReturnType<typeof setInterval> | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const idem = useRef<string | null>(null);
  const inFlight = useRef(false);
  const stepTitleRef = useRef<HTMLHeadingElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const govRef = useRef<HTMLSelectElement>(null);
  const catRef = useRef<HTMLFieldSetElement>(null);
  const problemRef = useRef<HTMLFieldSetElement>(null);
  const renewalsRef = useRef<HTMLFieldSetElement>(null);
  const stanceRef = useRef<HTMLFieldSetElement>(null);

  const init = useCallback(async () => {
    setInitError(null);
    const r = await apiFetch<{ idempotencyKey?: string }>("/api/vote/init", { method: "GET" });
    if (r.ok && r.data.idempotencyKey) {
      idem.current = r.data.idempotencyKey;
      setReady(true);
    } else {
      idem.current = null;
      setReady(false);
      setInitError("تعذر تجهيز النموذج. تحقق من اتصالك ثم أعد المحاولة.");
    }
  }, []);

  useEffect(() => {
    void init();
    try {
      const raw = sessionStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const d = JSON.parse(raw) as Partial<Draft>;
      const hasAny = !!(d.governorate || d.category || (d.problems && d.problems.length) || d.renewals || d.stance);
      if (hasAny) {
        setDraft(d as Draft);
        // Coming back from Telegram (or reloading) must not restart the wizard: resume on the
        // furthest step the saved answers already satisfy.
        if (d.governorate && d.category) setStep(d.problems?.length && d.renewals && d.stance ? 2 : 1);
      }
    } catch {
      /* a corrupt draft is simply ignored */
    }
  }, [init]);

  // Persist non-identifying answers only, and only while the form is in use.
  useEffect(() => {
    const d: Draft = { governorate, category, problems, renewals, stance };
    try {
      if (d.governorate || d.category || d.problems.length || d.renewals || d.stance) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
      else sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* storage can be disabled; the form still works without a draft */
    }
  }, [governorate, category, problems, renewals, stance]);

  const govName = useMemo(() => governorates.find((g) => g.slug === governorate)?.nameAr, [governorates, governorate]);
  const catName = useMemo(() => categories.find((c) => c.slug === category)?.nameAr, [categories, category]);
  const nameOk = displayName.trim().length === 0 || isTwoPartName(displayName);

  const stepErrors = useCallback(
    (index: number) => {
      const e: Record<string, string> = {};
      if (index === 0) {
        if (!governorate) e.governorate = "اختر محافظتك.";
        if (!category) e.category = "اختر الفئة الأقرب لك.";
        if (!nameOk) e.displayName = TWO_NAME_MESSAGE;
      }
      if (index === 1) {
        if (problems.length === 0) e.problem = "اختر مشكلة واحدة على الأقل — تقدر تختار أكتر من واحدة.";
        if (!renewals) e.renewals = "اختر عدد مرات التجديد.";
        if (!stance) e.stance = "اختر موقفك.";
      }
      if (index === 2 && !consent) e.consent = "الموافقة على معالجة البيانات مطلوبة للمتابعة.";
      return e;
    },
    [governorate, category, nameOk, problems, renewals, stance, consent]
  );

  const focusFirstError = (e: Record<string, string>) => {
    const order = ["displayName", "governorate", "category", "problem", "renewals", "stance", "consent"];
    const first = order.find((k) => e[k]);
    const el =
      first === "displayName" ? nameRef.current
      : first === "governorate" ? govRef.current
      : first === "category" ? catRef.current?.querySelector("input")
      : first === "problem" ? problemRef.current?.querySelector("input")
      : first === "renewals" ? renewalsRef.current?.querySelector("input")
      : first === "stance" ? stanceRef.current?.querySelector("input")
      : document.getElementById("consent");
    (el as HTMLElement | null)?.focus();
  };

  const stopPhonePoll = () => {
    if (phonePoll.current) clearInterval(phonePoll.current);
    phonePoll.current = null;
  };

  const startPhoneCheck = async () => {
    setPhoneGate((g) => ({ ...(g ?? {}), state: "waiting", message: undefined }));
    const r = await apiFetch<{ token: string; deepLink: string }>("/api/phone/challenge", { method: "POST" });
    if (!r.ok) {
      setPhoneGate({ state: "error", message: r.message });
      return;
    }
    setPhoneGate({ state: "waiting", token: r.data.token, deepLink: r.data.deepLink });
    window.open(r.data.deepLink, "_blank", "noopener");
    stopPhonePoll();
    phonePoll.current = setInterval(async () => {
      const s2 = await apiFetch<{ status: string }>(`/api/phone/status?token=${encodeURIComponent(r.data.token)}`);
      if (s2.ok && s2.data.status === "VERIFIED") {
        stopPhonePoll();
        setPhoneGate({ state: "verified", message: "تم التحقق. اضغط إرسال المشاركة لإتمامها." });
        setTs(null);
        setTsReset((n) => n + 1);
      } else if (s2.ok && (s2.data.status === "REJECTED" || s2.data.status === "EXPIRED")) {
        stopPhonePoll();
        setPhoneGate({
          state: "error",
          message: s2.data.status === "REJECTED" ? "الرقم ليس مصرياً، والتصويت مخصص لأهل مصر. شكراً لتفهّمك." : "انتهت صلاحية الرابط. جرّب مرة أخرى."
        });
      }
    }, 3000);
  };

  useEffect(() => () => stopPhonePoll(), []);

  const goNext = () => {
    const e = stepErrors(step);
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstError(e);
      return;
    }
    setStep((s) => Math.min(2, s + 1));
    requestAnimationFrame(() => stepTitleRef.current?.focus());
  };

  const goBack = () => {
    setErrors({});
    setStep((s) => Math.max(0, s - 1));
    requestAnimationFrame(() => stepTitleRef.current?.focus());
  };

  const jumpTo = (index: number) => {
    setErrors({});
    setStep(index);
    requestAnimationFrame(() => stepTitleRef.current?.focus());
  };

  async function submit() {
    const e = stepErrors(2);
    if (!ts) e.turnstile = "أكمل التحقق من أنك لست روبوتاً.";
    if (telegramIsRequired() && !telegramConnected) e.telegram = "سجّل الدخول بحساب تيليجرام لإتمام المشاركة.";
    setErrors(e);
    if (Object.keys(e).length) {
      if (e.telegram) setSubmitError("سجّل الدخول بحساب تيليجرام أعلى النموذج، ثم أرسل.");
      else if (e.turnstile) setSubmitError("انتظر لحظة حتى يكتمل التحقق من أنك لست روبوتاً، ثم أرسل.");
      else setSubmitError(null);
      return;
    }
    if (inFlight.current || !idem.current) return;
    inFlight.current = true;
    setBusy(true);
    setProgress("sending");
    setSubmitError(null);
    try {
      type VoteResponse = { ok?: boolean; token?: string; message?: string; code?: string };
      const r = await apiFetch<VoteResponse>("/api/vote", {
        method: "POST",
        headers: { "Idempotency-Key": idem.current },
        json: {
          displayName: displayName.trim() || undefined,
          governorate,
          category,
          problems,
          renewals,
          stance,
          consentProcessing: consent,
          showNameInGallery: showName && !!displayName.trim(),
          turnstileToken: ts,
          website
        }
      });

      const body = (r.ok ? r.data : (r.data as VoteResponse | undefined)) ?? {};
      // Created, replayed, or already voted from this browser: all three end on the card page.
      if (body.token && (r.ok || r.status === 409)) {
        setProgress("done");
        try {
          sessionStorage.removeItem(DRAFT_KEY);
          localStorage.setItem("uie_card", body.token);
        } catch {
          /* ignore */
        }
        // The card appears here, in place: no reload, no scroll jump.
        const d = await apiFetch<{ token?: string; card: MemberCardProps; shareUrl: string; canVerifyPhone: boolean; verified: boolean; shared: boolean }>(`/api/cards/${body.token}/data`);
        if (d.ok) {
          setCardView({ ...d.data, token: body.token });
          return;
        }
        router.push(`/card/${body.token}`);
        return;
      }

      setProgress("idle");
      if (r.ok) {
        setSubmitError("تعذر استلام رقم البطاقة. أعد المحاولة.");
        return;
      }
      if (r.status === 400 && (r.code === "no_session" || r.code === "bad_idempotency_key")) {
        await init();
        setSubmitError("انتهت صلاحية جلسة النموذج، وأعدنا تجهيزها. راجع إجاباتك واضغط إرسال مرة أخرى.");
        return;
      }
      if (r.status === 403 && r.code === "phone_required") {
        // Calm, single sentence. The panel only appears at the moment of voting.
        setPhoneGate({ state: "idle", message: r.message });
        setTs(null);
        setTsReset((n) => n + 1);
        return;
      }
      if (r.status === 429) {
        setSubmitError("جرّبت الإرسال مرات كثيرة في وقت قصير. انتظر بضع دقائق ثم أعد المحاولة.");
        return;
      }
      setSubmitError(r.message);
      setTs(null);
      setTsReset((n) => n + 1);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const applyDraft = () => {
    if (!draft) return;
    const govOk = governorates.some((g) => g.slug === draft.governorate);
    const catOk = categories.some((c) => c.slug === draft.category);
    if (govOk) setGovernorate(draft.governorate);
    if (catOk) setCategory(draft.category);
    const kept = (draft.problems ?? []).filter((k): k is ProblemKey => (PROBLEM_KEYS as string[]).includes(k));
    if (kept.length) setProblems(kept);
    if (draft.renewals && draft.renewals in RENEWAL_LABELS) setRenewals(draft.renewals as RenewalKey);
    if (draft.stance && draft.stance in STANCE_LABELS) setStance(draft.stance as StanceKey);
    setDraft(null);
    setStep(1);
  };

  const discardDraft = () => {
    setDraft(null);
    try {
      sessionStorage.removeItem(DRAFT_KEY);
    } catch {
      /* ignore */
    }
  };

  const summary = [
    { label: "الاسم", value: displayName.trim() || "بدون اسم", step: 0 },
    { label: "المحافظة", value: govName ?? "—", step: 0 },
    { label: "الفئة", value: catName ?? "—", step: 0 },
    { label: "المشاكل", value: problems.length ? problems.map((k) => PROBLEM_LABELS[k]).join(" · ") : "—", step: 1 },
    { label: "مرات التجديد شهرياً", value: renewals ? RENEWAL_LABELS[renewals] : "—", step: 1 },
    { label: "الموقف من إلغاء الباقات", value: stance ? STANCE_LABELS[stance] : "—", step: 1 }
  ];

  if (cardView) {
    return (
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-6 text-center">
          <span className="badge-success mx-auto">تم استلام مشاركتك</span>
          <h2 className="h2 mt-3">شكراً لمشاركتك</h2>
          <p className="mt-2 text-[14px] leading-7 text-ink-muted">هذه بطاقتك الرقمية. احفظها وشاركها مع من يهمه الأمر.</p>
        </div>
        <CardActions
          token={cardView.token}
          card={cardView.card}
          shareUrl={cardView.shareUrl}
          canVerifyPhone={cardView.canVerifyPhone}
          verified={cardView.verified}
          shared={cardView.shared}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      {draft && (
        <div className="mb-4">
          <StatusMessage tone="info">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>وجدنا إجابات محفوظة من زيارة سابقة على هذا الجهاز.</span>
              <span className="flex gap-2">
                <button type="button" className="btn-secondary btn-sm" onClick={applyDraft}>استئناف</button>
                <button type="button" className="btn-ghost btn-sm" onClick={discardDraft}>بدء من جديد</button>
              </span>
            </div>
          </StatusMessage>
        </div>
      )}

      <div className="card card-pad sm:p-7">
        {/* Progress */}
        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between text-[13px] text-ink-muted">
            <span>الخطوة <span className="tnum">{step + 1}</span> من <span className="tnum">3</span></span>
            <span className="text-ink-faint">{STEPS[step]}</span>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={3}
            aria-valuenow={step + 1}
            aria-label="تقدّم المشاركة"
          >
            <div className="h-full rounded-full bg-teal-500 transition-[width] duration-300 ease-out" style={{ width: `${((step + 1) / 3) * 100}%` }} />
          </div>
          <ol className="mt-3 hidden gap-2 text-[13px] sm:flex">
            {STEPS.map((s, i) => (
              <li key={s} className="flex-1">
                <button
                  type="button"
                  onClick={() => (i < step ? jumpTo(i) : undefined)}
                  disabled={i > step}
                  aria-current={i === step ? "step" : undefined}
                  className={`w-full rounded-lg px-2 py-1 text-start transition-colors ${
                    i === step ? "text-ink" : i < step ? "text-teal-300 hover:bg-white/5" : "text-ink-faint"
                  }`}
                >
                  {i + 1}. {s}
                </button>
              </li>
            ))}
          </ol>
        </div>

        <h2 ref={stepTitleRef} tabIndex={-1} className="sr-only">{STEPS[step]}</h2>

        {/* Telegram users who never pressed Start would finish the survey and get no card message. */}
        <div className="mb-6 empty:mb-0">
          <TelegramStartNotice />
        </div>

        <div key={step} className="animate-fade-up space-y-6">
          {step === 0 && (
            <>
              <div>
                <label htmlFor="name" className="label">
                  الاسم الأول واسم العائلة <span className="text-ink-faint">(اختياري)</span>
                </label>
                <input
                  id="name"
                  ref={nameRef}
                  className={`field ${errors.displayName ? "field-invalid" : ""}`}
                  maxLength={40}
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    if (errors.displayName) setErrors((p) => ({ ...p, displayName: "" }));
                  }}
                  placeholder="مثال: أحمد كريم"
                  autoComplete="off"
                  aria-invalid={!!errors.displayName}
                  aria-describedby="name-hint"
                />
                <p id="name-hint" className="hint">
                  يظهر على بطاقتك فقط. اكتب اسمين على الأقل إن أدخلت اسماً، ولن يُعرض علناً إلا بموافقتك في الخطوة الأخيرة.
                </p>
                <FieldError id="name-err">{errors.displayName}</FieldError>
              </div>

              <div>
                <label htmlFor="gov" className="label">المحافظة <span className="text-danger" aria-hidden="true">*</span></label>
                <select
                  id="gov"
                  ref={govRef}
                  className={`field ${errors.governorate ? "field-invalid" : ""}`}
                  value={governorate}
                  onChange={(e) => {
                    setGovernorate(e.target.value);
                    if (errors.governorate) setErrors((p) => ({ ...p, governorate: "" }));
                  }}
                  aria-invalid={!!errors.governorate}
                  aria-describedby={errors.governorate ? "gov-err" : undefined}
                  required
                >
                  <option value="">اختر المحافظة</option>
                  {governorates.map((g) => (
                    <option key={g.slug} value={g.slug}>{g.nameAr}</option>
                  ))}
                </select>
                <FieldError id="gov-err">{errors.governorate}</FieldError>
              </div>

              <fieldset ref={catRef} aria-describedby={errors.category ? "cat-err" : undefined}>
                <legend className="label">الفئة <span className="text-danger" aria-hidden="true">*</span></legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {categories.map((c) => (
                    <Choice
                      key={c.slug}
                      name="category"
                      value={c.slug}
                      current={category}
                      label={c.nameAr}
                      onPick={(v) => {
                        setCategory(v);
                        if (errors.category) setErrors((p) => ({ ...p, category: "" }));
                      }}
                    />
                  ))}
                </div>
                <FieldError id="cat-err">{errors.category}</FieldError>
              </fieldset>
            </>
          )}

          {step === 1 && (
            <>
              <fieldset ref={problemRef}>
                <legend className="label">
                  إيه المشاكل اللي بتقابلك مع الباقات المحدودة؟ <span className="text-danger" aria-hidden="true">*</span>
                </legend>
                <p id="problem-hint" className="mb-2 text-[12px] leading-5 text-ink-muted">
                  تقدر تختار أكتر من مشكلة — اختر كل اللي ينطبق عليك.
                </p>
                <div className="grid gap-2">
                  {PROBLEM_KEYS.map((k) => (
                    <MultiChoice
                      key={k}
                      name="problem"
                      value={k}
                      selected={problems.includes(k)}
                      label={PROBLEM_LABELS[k]}
                      onToggle={(v) => {
                        setProblems((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
                        if (errors.problem) setErrors((p) => ({ ...p, problem: "" }));
                      }}
                    />
                  ))}
                </div>
                <FieldError id="problem-err">{errors.problem}</FieldError>
              </fieldset>

              <fieldset ref={renewalsRef}>
                <legend className="label">كم مرة تجدد الباقة شهرياً؟ <span className="text-danger" aria-hidden="true">*</span></legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(RENEWAL_LABELS) as RenewalKey[]).map((k) => (
                    <Choice
                      key={k}
                      name="renewals"
                      value={k}
                      current={renewals}
                      label={RENEWAL_LABELS[k]}
                      onPick={(v) => {
                        setRenewals(v);
                        if (errors.renewals) setErrors((p) => ({ ...p, renewals: "" }));
                      }}
                    />
                  ))}
                </div>
                <FieldError id="renewals-err">{errors.renewals}</FieldError>
              </fieldset>

              <fieldset ref={stanceRef}>
                <legend className="label">هل تؤيد إلغاء نظام الباقات المحدودة وتوفير إنترنت منزلي غير محدود؟ <span className="text-danger" aria-hidden="true">*</span></legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(Object.keys(STANCE_LABELS) as StanceKey[]).map((k) => (
                    <Choice
                      key={k}
                      name="stance"
                      value={k}
                      current={stance}
                      label={STANCE_LABELS[k]}
                      onPick={(v) => {
                        setStance(v);
                        if (errors.stance) setErrors((p) => ({ ...p, stance: "" }));
                      }}
                    />
                  ))}
                </div>
                <FieldError id="stance-err">{errors.stance}</FieldError>
              </fieldset>
            </>
          )}

          {step === 2 && (
            <>
              <section aria-labelledby="review">
                <div className="mb-3 flex items-center justify-between">
                  <h3 id="review" className="text-sm font-semibold text-ink">راجع إجاباتك</h3>
                  <span className="text-[13px] text-ink-faint">يمكنك التعديل قبل الإرسال</span>
                </div>
                <dl className="divide-y divide-white/5 overflow-hidden rounded-xl border border-subtle">
                  {summary.map((row) => (
                    <div key={row.label} className="flex items-start justify-between gap-3 px-4 py-3">
                      <dt className="text-[13px] text-ink-muted">{row.label}</dt>
                      <dd className="flex items-start gap-2 text-end text-[13px] font-medium text-ink">
                        <span>{row.value}</span>
                        <button type="button" onClick={() => jumpTo(row.step)} className="btn-ghost btn-sm !min-h-0 !px-2 !py-0.5 text-teal-300">
                          تعديل
                        </button>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              <div className="space-y-3">
                <label htmlFor="consent" className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-[13px] leading-6 ${errors.consent ? "border-danger-border bg-danger-bg" : "border-subtle bg-navy-900/40"}`}>
                  <input
                    id="consent"
                    type="checkbox"
                    className="mt-1 h-4 w-4 shrink-0 accent-teal-500"
                    checked={consent}
                    onChange={(e) => {
                      setConsent(e.target.checked);
                      if (errors.consent) setErrors((p) => ({ ...p, consent: "" }));
                    }}
                    aria-describedby="consent-hint"
                    aria-invalid={!!errors.consent}
                  />
                  <span>
                    أوافق صراحةً على معالجة إجاباتي لأغراض هذا الاستطلاع وفق{" "}
                    <a href="/privacy" target="_blank" rel="noopener" className="btn-link">سياسة الخصوصية</a>. (مطلوب)
                  </span>
                </label>
                <p id="consent-hint" className="sr-only">الموافقة مطلوبة قبل الإرسال.</p>
                <FieldError id="consent-err">{errors.consent}</FieldError>

                <label className={`flex items-start gap-3 rounded-xl border border-subtle bg-navy-900/40 p-3.5 text-[13px] leading-6 ${displayName.trim() ? "cursor-pointer" : "opacity-55"}`}>
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 shrink-0 accent-teal-500"
                    disabled={!displayName.trim()}
                    checked={showName && !!displayName.trim()}
                    onChange={(e) => setShowName(e.target.checked)}
                  />
                  <span>أوافق (اختيارياً) على عرض اسمي في معرض المشاركين وفي صورة المشاركة الاجتماعية.</span>
                </label>
              </div>

              {/* Honeypot: hidden from people and assistive technology, still submitted. */}
              <div className="hp-field" aria-hidden="true">
                <label>الموقع الإلكتروني<input type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" /></label>
              </div>

              <TelegramLogin onStatus={setTelegramConnected} />
              <FieldError id="telegram-err">{errors.telegram}</FieldError>

              <TurnstileWidget onToken={setTs} resetKey={tsReset} />
              <FieldError id="ts-err">{errors.turnstile}</FieldError>
            </>
          )}
        </div>

        {phoneGate && (
          <div className="mt-5 rounded-xl border border-subtle bg-navy-900/60 px-4 py-3.5">
            <p className="text-[13px] leading-6 text-ink">
              {phoneGate.state === "error" ? phoneGate.message : phoneGate.state === "verified" ? "تم التحقق من رقمك المصري." : phoneGate.message ?? "التصويت مخصص لأهل مصر. لو رقمك مصري، شارك رقمك من البوت لإتمام المشاركة."}
            </p>
            {(phoneGate.state === "idle" || phoneGate.state === "error") && (
              <button type="button" className="btn-secondary btn-sm mt-2.5" onClick={() => void startPhoneCheck()}>
                شارك رقمي
              </button>
            )}
            {phoneGate.state === "waiting" && (
              <p className="mt-2 flex items-center gap-2 text-[12px] text-ink-muted">
                <span aria-hidden="true" className="h-3 w-3 animate-spin rounded-full border-2 border-ink-faint border-t-transparent" />
                في انتظار مشاركة الرقم في البوت…{" "}
                <a className="btn-link" href={phoneGate.deepLink} target="_blank" rel="noopener">فتح البوت</a>
              </p>
            )}
          </div>
        )}
        {submitError && (
          <div className="mt-5">
            <StatusMessage tone="error">{submitError}</StatusMessage>
          </div>
        )}
        {initError && (
          <div className="mt-5">
            <StatusMessage tone="warn">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>{initError}</span>
                <button type="button" className="btn-secondary btn-sm" onClick={() => void init()}>إعادة المحاولة</button>
              </div>
            </StatusMessage>
          </div>
        )}

        <div className="mt-7 flex items-center justify-between gap-3 border-t border-subtle pt-5">
          <button type="button" className="btn-ghost" onClick={goBack} disabled={step === 0 || busy}>السابق</button>
          {step < 2 ? (
            <button type="button" className="btn-primary" onClick={goNext}>التالي</button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={submit}
              disabled={busy || progress === "done" || !ready}
              aria-busy={busy}
            >
              {busy ? "جارٍ الإرسال..." : "إرسال المشاركة"}
            </button>
          )}
        </div>
      </div>

      <p className="mt-4 text-center text-xs leading-6 text-ink-faint">
        لا نطلب تسجيلاً. تُحتسب مشاركتك بعد اجتياز التحقق الآلي، ولا تُحتسب إذا وُضعت قيد المراجعة أو رُفضت.
      </p>
    </div>
  );
}
