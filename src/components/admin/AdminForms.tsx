"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionDialog } from "./ActionDialog";
import { apiFetch } from "@/lib/client/api";
import { StatusMessage } from "../ui/Feedback";
import { TotpInput } from "../ui/TotpInput";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totp, setTotp] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (totp.length !== 6) {
      setErr("أدخل رمز المصادقة الثنائية كاملاً.");
      return;
    }
    setBusy(true);
    setErr(null);
    const r = await apiFetch("/api/admin/login", { method: "POST", json: { email, password, totp } });
    setBusy(false);
    if (r.ok) {
      router.replace("/admin");
      router.refresh();
      return;
    }
    setErr(r.message);
    setTotp("");
  }

  return (
    <form onSubmit={submit} className="card mx-auto w-full max-w-sm card-pad space-y-4">
      <div>
        <h1 className="font-display text-xl font-bold text-ink">دخول الإدارة</h1>
        <p className="mt-1 text-[13px] text-ink-muted">الحساب محمي بكلمة مرور ورمز مصادقة ثنائية. كل محاولة تُسجَّل.</p>
      </div>
      <div>
        <label htmlFor="email" className="label">البريد الإلكتروني</label>
        <input id="email" className="field" dir="ltr" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </div>
      <div>
        <label htmlFor="password" className="label">كلمة المرور</label>
        <input id="password" className="field" dir="ltr" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </div>
      <TotpInput label="رمز المصادقة الثنائية" value={totp} onChange={setTotp} onComplete={() => undefined} invalid={!!err} />
      {err && <StatusMessage tone="error">{err}</StatusMessage>}
      <button className="btn-primary w-full" disabled={busy}>{busy ? "جارٍ الدخول..." : "دخول"}</button>
    </form>
  );
}

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost btn-sm"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await apiFetch("/api/admin/logout", { method: "POST", json: {} });
        router.replace("/admin/login");
        router.refresh();
      }}
    >
      {busy ? "..." : "خروج"}
    </button>
  );
}

export function EmergencyPanel({ flags }: { flags: { votingOpen: boolean; maintenance: boolean; quarantine: boolean } }) {
  const router = useRouter();
  const [target, setTarget] = useState<{ flag: keyof typeof flags; next: boolean; label: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const items: { flag: keyof typeof flags; label: string; hint: string; danger?: boolean }[] = [
    { flag: "votingOpen", label: "استقبال المشاركات", hint: "إيقافه يمنع أي مشاركة جديدة فوراً دون حذف شيء." },
    { flag: "quarantine", label: "عزل المشاركات الجديدة", hint: "كل مشاركة جديدة تُوضع قيد المراجعة ولا تدخل الأرقام.", danger: true },
    { flag: "maintenance", label: "وضع الصيانة للموقع العام", hint: "الموقع العام يعرض صفحة صيانة، ولوحة الإدارة تبقى متاحة.", danger: true }
  ];

  return (
    <div className="space-y-3">
      {items.map((i) => (
        <div key={i.flag} className="card card-pad flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">{i.label}</p>
            <p className="mt-1 text-[12px] leading-5 text-ink-muted">{i.hint}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className={flags[i.flag] ? (i.danger ? "badge-warn" : "badge-teal") : "badge-neutral"}>{flags[i.flag] ? "مفعّل" : "متوقف"}</span>
            <button
              type="button"
              className={i.danger ? "btn-danger btn-sm" : "btn-secondary btn-sm"}
              onClick={() => setTarget({ flag: i.flag, next: !flags[i.flag], label: i.label })}
            >
              {flags[i.flag] ? "إيقاف" : "تفعيل"}
            </button>
          </div>
        </div>
      ))}
      {msg && <StatusMessage tone="error">{msg}</StatusMessage>}
      <ActionDialog
        open={!!target}
        onClose={() => setTarget(null)}
        title={target ? `${target.next ? "تفعيل" : "إيقاف"}: ${target.label}` : ""}
        description="إجراء حساس يُسجَّل في سجل التدقيق ويُنشئ حدثاً أمنياً."
        confirmLabel="تأكيد"
        danger
        onSubmit={async ({ totp }) => {
          if (!target) return { ok: false, message: "لا يوجد إجراء" };
          const r = await apiFetch("/api/admin/emergency", { method: "POST", json: { flag: target.flag, value: target.next, totp } });
          return r.ok ? { ok: true } : { ok: false, message: r.message };
        }}
        onDone={() => {
          setMsg(null);
          router.refresh();
        }}
      />
    </div>
  );
}

export function OptionToggle({ type, id, active, name }: { type: "governorate" | "category"; id: number; active: boolean; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn-ghost btn-sm !min-h-8 !px-2.5" onClick={() => setOpen(true)}>
        {active ? "تعطيل" : "تفعيل"}
      </button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`${active ? "تعطيل" : "تفعيل"}: ${name}`}
        description="التعطيل يخفي الخيار من نموذج المشاركة فقط، ولا يغيّر أي مشاركة مسجّلة."
        confirmLabel={active ? "تعطيل" : "تفعيل"}
        onSubmit={async ({ totp }) => {
          const r = await apiFetch("/api/admin/settings", { method: "PATCH", json: { type, id, active: !active, totp } });
          return r.ok ? { ok: true } : { ok: false, message: r.message };
        }}
        onDone={() => router.refresh()}
      />
    </>
  );
}

export function ExportButtons() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<"csv" | "xlsx">("csv");
  const [msg, setMsg] = useState<string | null>(null);

  async function run(totp: string) {
    const res = await fetch("/api/admin/export", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Requested-With": "uie" },
      body: JSON.stringify({ format, totp })
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { message?: string };
      return { ok: false as const, message: body.message ?? "تعذر التصدير" };
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `uie-export.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg(`تم تصدير ${format.toUpperCase()} ويُسجَّل في سجل التدقيق.`);
    return { ok: true as const };
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn-primary btn-sm" onClick={() => { setFormat("csv"); setOpen(true); }}>تصدير CSV</button>
      <button className="btn-secondary btn-sm" onClick={() => { setFormat("xlsx"); setOpen(true); }}>تصدير Excel</button>
      <button className="btn-ghost btn-sm" onClick={() => window.print()}>طباعة / حفظ PDF</button>
      {msg && <span className="text-[12px] text-ink-muted">{msg}</span>}
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={`تصدير ${format.toUpperCase()}`}
        description="التصدير يحتوي بيانات المشاركات ويُسجَّل باسمك في سجل التدقيق. لا تشاركه خارج نطاق العمل."
        confirmLabel="تصدير"
        onSubmit={async ({ totp }) => run(totp)}
        onDone={() => router.refresh()}
      />
    </div>
  );
}
