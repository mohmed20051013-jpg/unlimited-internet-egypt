"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { Modal } from "../ui/Modal";
import { TotpInput } from "../ui/TotpInput";
import { StatusMessage } from "../ui/Feedback";
import { apiFetch } from "@/lib/client/api";

type Result = { ok: true } | { ok: false; message: string };

/**
 * One dialog for every sensitive admin action: optional reason + a fresh 6-digit TOTP code.
 * Replaces window.prompt/window.alert: the action, its target and its confirmation are visible
 * on screen, and the code is typed in a real six-box field that supports paste.
 */
export function ActionDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  danger,
  reason,
  totp = true,
  onSubmit,
  onDone
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  confirmLabel: string;
  danger?: boolean;
  reason?: { label: string; placeholder?: string; minLength: number };
  totp?: boolean;
  onSubmit: (values: { totp: string; reason?: string }) => Promise<Result>;
  onDone?: (values: { totp: string; reason?: string }) => void;
}) {
  const [code, setCode] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasonId = useId();

  useEffect(() => {
    if (open) {
      setCode("");
      setText("");
      setError(null);
      setBusy(false);
    }
  }, [open]);

  const submit = useCallback(async () => {
    if (reason && text.trim().length < reason.minLength) {
      setError(`السبب مطلوب (${reason.minLength} أحرف على الأقل).`);
      return;
    }
    // A Telegram-linked admin confirms by signing in with Telegram instead of typing a code, so an
    // empty code is allowed to reach the server: it answers either "reauth_required" (Telegram) or
    // "أدخل رمز المصادقة الثنائية" for an admin who uses TOTP.
    if (totp && code.length > 0 && code.length !== 6) {
      setError("رمز المصادقة الثنائية ستة أرقام، أو اتركه فارغاً للتأكيد بتليجرام.");
      return;
    }
    setBusy(true);
    setError(null);
    const r = await onSubmit({ totp: code, reason: reason ? text.trim() : undefined });
    setBusy(false);
    if (r.ok) {
      onDone?.({ totp: code, reason: reason ? text.trim() : undefined });
      onClose();
    } else {
      setError(r.message);
    }
  }, [code, text, reason, totp, onSubmit, onDone, onClose]);

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={busy}>إلغاء</button>
          <button type="button" className={danger ? "btn-danger" : "btn-primary"} onClick={submit} disabled={busy} aria-busy={busy}>
            {busy ? "جارٍ التنفيذ..." : confirmLabel}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {reason && (
          <div>
            <label htmlFor={reasonId} className="label">{reason.label}</label>
            <textarea
              id={reasonId}
              className="field min-h-[88px] resize-y"
              value={text}
              maxLength={300}
              placeholder={reason.placeholder}
              onChange={(e) => setText(e.target.value)}
              aria-describedby={`${reasonId}-hint`}
            />
            <p id={`${reasonId}-hint`} className="hint">سبب داخلي لا يُعرض للعامة. {text.trim().length}/300</p>
          </div>
        )}
        {totp && (
          <div className="space-y-1">
            <TotpInput label="رمز المصادقة الثنائية (اختياري لحساب تيليجرام)" value={code} onChange={setCode} onComplete={() => undefined} autoFocus={!reason} />
            <p className="hint">لو داخل بحساب تيليجرام، سيب الحقل فاضي واضغط التأكيد — هيطلب منك تأكيد بتليجرام وتكمّل العملية تلقائياً.</p>
          </div>
        )}
        {error && <StatusMessage tone="error">{error}</StatusMessage>}
      </div>
    </Modal>
  );
}

/** Small helper hook so pages can open one dialog at a time without repeating state plumbing. */
export function useDialog<T>() {
  const [state, setState] = useState<{ open: boolean; payload: T | null }>({ open: false, payload: null });
  return {
    open: state.open,
    payload: state.payload,
    show: (payload: T) => setState({ open: true, payload }),
    hide: () => setState({ open: false, payload: null })
  };
}

export { apiFetch };
