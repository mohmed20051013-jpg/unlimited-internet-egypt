"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal } from "../ui/Modal";
import { ActionDialog } from "./ActionDialog";
import { apiFetch } from "@/lib/client/api";
import { StatusMessage } from "../ui/Feedback";
import { ADMIN_ROLES } from "@/lib/constants";

const ROLE_HINT: Record<string, string> = {
  SUPER_ADMIN: "كل الصلاحيات، بما فيها إدارة المشرفين والتصدير.",
  SECURITY_ADMIN: "الأمان والطوارئ وسجل التدقيق ومراجعة المشاركات. لا يضيف مشرفين.",
  MODERATOR: "مراجعة المشاركات وقبولها أو رفضها فقط.",
  ANALYTICS_VIEWER: "قراءة التحليلات والتصدير فقط."
};

export function AddAdminDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("MODERATOR");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ secret: string; qr: string; otpauthUri: string; email: string } | null>(null);

  useEffect(() => {
    if (open) {
      setEmail("");
      setRole("MODERATOR");
      setPassword("");
      setCode("");
      setError(null);
      setCreated(null);
    }
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== 6) {
      setError("أدخل رمز المصادقة الثنائية الخاص بك (6 أرقام).");
      return;
    }
    setBusy(true);
    setError(null);
    const r = await apiFetch<{ secret: string; qr: string; otpauthUri: string }>("/api/admin/admins", {
      method: "POST",
      json: { email, role, password, totp: code }
    });
    setBusy(false);
    if (r.ok) {
      setCreated({ ...r.data, email });
      router.refresh();
    } else {
      setError(r.message);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={created ? "تم إنشاء المشرف" : "إضافة مشرف"}
      description={created ? undefined : "كلمة المرور يختارها المدير العام وتُسلَّم للمشرف عبر قناة آمنة. رمز المصادقة الثنائية يُنشئه الخادم ويُعرض مرة واحدة فقط."}
      size={created ? "md" : "sm"}
      footer={created ? <button className="btn-primary" onClick={onClose}>تم</button> : undefined}
    >
      {created ? (
        <div className="space-y-4">
          <StatusMessage tone="warn">
            اكتب السر الآن أو امسح رمز QR. لن يُعرض مرة أخرى بعد إغلاق هذه النافذة.
          </StatusMessage>
          <div className="flex flex-col items-center gap-3 rounded-xl border border-subtle p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={created.qr} alt="رمز QR لإعداد المصادقة الثنائية" width={200} height={200} className="rounded-lg bg-white p-2" />
            <p className="text-[13px] text-ink-muted">السر: <code className="select-all break-all rounded bg-white/5 px-2 py-1 text-ink" dir="ltr">{created.secret}</code></p>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => void navigator.clipboard?.writeText(created.secret)}
            >
              نسخ السر
            </button>
          </div>
          <p className="text-[12px] leading-6 text-ink-muted">
            سلّم إلى <span dir="ltr" className="text-ink">{created.email}</span> كلمة المرور التي اخترتها والسر عبر قناة آمنة، واطلب منه تغيير كلمة المرور بعد أول دخول.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="new-email" className="label">البريد الإلكتروني</label>
            <input id="new-email" className="field" dir="ltr" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="off" />
          </div>
          <div>
            <label htmlFor="new-role" className="label">الدور (أقل صلاحية ممكنة)</label>
            <select id="new-role" className="field" value={role} onChange={(e) => setRole(e.target.value)}>
              {ADMIN_ROLES.map((r) => (
                <option key={r.key} value={r.key}>{r.nameAr}</option>
              ))}
            </select>
            <p className="hint">{ROLE_HINT[role]}</p>
          </div>
          <div>
            <label htmlFor="new-pass" className="label">كلمة المرور الأولية</label>
            <input id="new-pass" className="field" dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={12} autoComplete="new-password" />
            <p className="hint">12 حرفاً على الأقل، مع حروف وأرقام.</p>
          </div>
          <div>
            <label htmlFor="new-totp" className="label">رمز المصادقة الثنائية الخاص بك</label>
            <input
              id="new-totp"
              className="field tnum text-center"
              dir="ltr"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              required
            />
          </div>
          {error && <StatusMessage tone="error">{error}</StatusMessage>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>إلغاء</button>
            <button className="btn-primary" disabled={busy}>{busy ? "جارٍ الإنشاء..." : "إنشاء المشرف"}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

type SessionRow = { id: string; createdAt: string; lastSeenAt: string; expiresAt: string; userAgent: string | null; ipPrefix: string | null };

const fmt = (iso: string) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(iso));

export function SessionsDialog({ adminId, email, open, onClose }: { adminId: string; email: string; open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [rows, setRows] = useState<SessionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revoke, setRevoke] = useState<{ sessionId?: string; label: string } | null>(null);

  const load = useCallback(async () => {
    setRows(null);
    setError(null);
    const r = await apiFetch<{ sessions: SessionRow[]; current: string }>(`/api/admin/sessions?adminId=${adminId}`);
    if (r.ok) setRows(r.data.sessions);
    else setError(r.message);
  }, [adminId]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  return (
    <>
      <Modal open={open} onClose={onClose} title={`الجلسات النشطة — ${email}`} description="إنهاء الجلسة يقطع الوصول فوراً على ذلك المتصفح." size="md">
        {error && <StatusMessage tone="error">{error}</StatusMessage>}
        {!rows && !error && <p className="py-6 text-center text-[13px] text-ink-muted">جارٍ التحميل…</p>}
        {rows && rows.length === 0 && <p className="py-6 text-center text-[13px] text-ink-muted">لا جلسات نشطة.</p>}
        {rows && rows.length > 0 && (
          <div className="space-y-2">
            {rows.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-subtle px-3 py-2 text-[12px]">
                <div className="min-w-0">
                  <p className="text-ink">{s.userAgent ? s.userAgent.slice(0, 60) : "جهاز غير معروف"}</p>
                  <p className="text-ink-faint" dir="ltr">آخر نشاط: {fmt(s.lastSeenAt)} · IP: {s.ipPrefix ?? "—"}</p>
                </div>
                <button type="button" className="btn-danger btn-sm !min-h-8 !px-2.5" onClick={() => setRevoke({ sessionId: s.id, label: s.userAgent?.slice(0, 40) ?? "جلسة" })}>
                  إنهاء
                </button>
              </div>
            ))}
            <button type="button" className="btn-danger btn-sm mt-2" onClick={() => setRevoke({ label: "كل الجلسات" })}>
              إنهاء كل الجلسات
            </button>
          </div>
        )}
      </Modal>

      <ActionDialog
        open={!!revoke}
        onClose={() => setRevoke(null)}
        title={`إنهاء ${revoke?.label ?? ""}`}
        description="إجراء حساس يُسجَّل في سجل التدقيق."
        confirmLabel="إنهاء"
        danger
        onSubmit={async ({ totp }) => {
          const r = await apiFetch<{ revoked: number }>("/api/admin/sessions", { method: "POST", json: { adminId, sessionId: revoke?.sessionId, totp } });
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

export function AdminRowActions({ admin, self }: { admin: { id: string; email: string; role: string; active: boolean }; self: boolean }) {
  const router = useRouter();
  const [roleDialog, setRoleDialog] = useState<string | null>(null);
  const [activeDialog, setActiveDialog] = useState(false);
  const [sessions, setSessions] = useState(false);

  if (self) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-ink-faint">حسابك</span>
        <button type="button" className="btn-ghost btn-sm !min-h-8 !px-2.5" onClick={() => setSessions(true)}>جلساتي</button>
        <SessionsDialog adminId={admin.id} email={admin.email} open={sessions} onClose={() => setSessions(false)} />
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className="field !min-h-9 !w-auto !py-1 text-[12px]"
        value={admin.role}
        onChange={(e) => setRoleDialog(e.target.value)}
        aria-label={`دور ${admin.email}`}
      >
        {ADMIN_ROLES.map((r) => (
          <option key={r.key} value={r.key}>{r.nameAr}</option>
        ))}
      </select>
      <button type="button" className="btn-secondary btn-sm !min-h-8 !px-2.5" onClick={() => setSessions(true)}>الجلسات</button>
      <button type="button" className={admin.active ? "btn-danger btn-sm !min-h-8 !px-2.5" : "btn-secondary btn-sm !min-h-8 !px-2.5"} onClick={() => setActiveDialog(true)}>
        {admin.active ? "تعطيل" : "تفعيل"}
      </button>

      <ActionDialog
        open={!!roleDialog}
        onClose={() => setRoleDialog(null)}
        title={`تغيير دور ${admin.email}`}
        description={`الدور الجديد: ${ADMIN_ROLES.find((r) => r.key === roleDialog)?.nameAr ?? ""}. تغيير الدور ينهي كل جلسات المشرف فوراً ليعمل بالصلاحيات الجديدة.`}
        confirmLabel="تغيير الدور"
        onSubmit={async ({ totp }) => {
          const r = await apiFetch("/api/admin/admins", { method: "PATCH", json: { action: "set_role", id: admin.id, role: roleDialog, totp } });
          return r.ok ? { ok: true } : { ok: false, message: r.message };
        }}
        onDone={() => router.refresh()}
      />

      <ActionDialog
        open={activeDialog}
        onClose={() => setActiveDialog(false)}
        title={`${admin.active ? "تعطيل" : "تفعيل"} ${admin.email}`}
        description={admin.active ? "التعطيل يمنع الدخول وينهي جلساته الحالية. لا يُحذف أي سجل." : "إعادة التفعيل تسمح بالدخول من جديد."}
        confirmLabel={admin.active ? "تعطيل" : "تفعيل"}
        danger={admin.active}
        onSubmit={async ({ totp }) => {
          const r = await apiFetch("/api/admin/admins", { method: "PATCH", json: { action: admin.active ? "deactivate" : "activate", id: admin.id, totp } });
          return r.ok ? { ok: true } : { ok: false, message: r.message };
        }}
        onDone={() => router.refresh()}
      />

      <SessionsDialog adminId={admin.id} email={admin.email} open={sessions} onClose={() => setSessions(false)} />
    </div>
  );
}

export function AddAdminButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn-primary btn-sm" onClick={() => setOpen(true)}>إضافة مشرف</button>
      <AddAdminDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
