"use client";
import { useState } from "react";
import { TurnstileWidget } from "../security/TurnstileWidget";

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "uie" }, body: JSON.stringify(body) });
  return { ok: res.ok, data: (await res.json().catch(() => ({}))) as { message?: string } };
}

/** Optional stronger verification level. The phone number is sent to the SMS provider only; the database stores an HMAC. */
export function PhoneVerify({ token }: { token: string }) {
  const [step, setStep] = useState<"phone" | "code" | "done">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [ts, setTs] = useState<string | null>(null);
  const [reset, setReset] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true); setErr(null);
    const r = await post(`/api/cards/${token}/otp/start`, { phone, turnstileToken: ts });
    setBusy(false);
    if (r.ok) setStep("code");
    else { setErr(r.data.message ?? "تعذر إرسال الرمز"); setReset((n) => n + 1); }
  }
  async function verify() {
    setBusy(true); setErr(null);
    const r = await post(`/api/cards/${token}/otp/verify`, { phone, code });
    setBusy(false);
    if (r.ok) { setStep("done"); setTimeout(() => location.reload(), 1200); }
    else setErr(r.data.message ?? "الرمز غير صحيح");
  }

  if (step === "done") return <p className="text-ink">تم توثيق مشاركتك برقم الهاتف.</p>;
  return (
    <section className="card card-pad w-full max-w-md space-y-3 p-5" aria-labelledby="pv">
      <h2 id="pv" className="font-semibold text-ink">توثيق اختياري برقم الهاتف</h2>
      <p className="text-xs text-ink-faint">لا يُشترط للمشاركة. لا نحتفظ برقمك؛ نخزّن بصمة مشفّرة فقط لمنع استخدام الرقم في أكثر من مشاركة.</p>
      {step === "phone" ? (
        <>
          <input className="field" dir="ltr" inputMode="tel" placeholder="+201001234567" value={phone} onChange={(e) => setPhone(e.target.value)} aria-label="رقم الهاتف بالصيغة الدولية" />
          <TurnstileWidget onToken={setTs} resetKey={reset} />
          <button className="btn-primary w-full" disabled={busy || !ts || phone.length < 9} onClick={start}>إرسال الرمز</button>
        </>
      ) : (
        <>
          <input className="field" dir="ltr" inputMode="numeric" maxLength={8} placeholder="000000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-label="رمز التحقق" />
          <button className="btn-primary w-full" disabled={busy || code.length < 4} onClick={verify}>تأكيد الرمز</button>
        </>
      )}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </section>
  );
}
