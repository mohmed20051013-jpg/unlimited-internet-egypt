"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/client/api";

export const telegramConfigured = () => !!process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;
export const telegramIsRequired = () => process.env.NEXT_PUBLIC_REQUIRE_TELEGRAM_LOGIN === "true" && telegramConfigured();

type Status = { connected: boolean; available: boolean; displayName: string | null };

export function useTelegramStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const refresh = useCallback(async () => {
    const r = await apiFetch<Status>("/api/telegram/status");
    if (r.ok) setStatus(r.data);
    else setStatus({ connected: false, available: false, displayName: null });
  }, []);
  useEffect(() => {
    if (telegramConfigured()) void refresh();
    else setStatus({ connected: false, available: false, displayName: null });
  }, [refresh]);
  return { status, refresh };
}

/**
 * Telegram login through Telegram's own redirect flow (no third-party script on our pages, so the
 * strict CSP stays intact). The server verifies the signature and keeps only a short-lived
 * binding; the page learns the result from /api/telegram/status.
 */
export function TelegramLogin({ onStatus }: { onStatus?: (connected: boolean) => void }) {
  const { status, refresh } = useTelegramStatus();
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (poll.current) clearInterval(poll.current); }, []);

  /** Telegram opens in a popup, so the page never navigates and keeps its place and scroll. */
  function openPopup() {
    window.open("/api/telegram/start?popup=1", "uie-telegram-auth", "width=520,height=700,menubar=no,toolbar=no");
    if (poll.current) clearInterval(poll.current);
    const started = Date.now();
    poll.current = setInterval(() => {
      void refresh();
      if (Date.now() - started > 120000 && poll.current) {
        clearInterval(poll.current);
        poll.current = null;
      }
    }, 1500);
  }

  useEffect(() => {
    if (status) onStatus?.(status.connected);
  }, [status, onStatus]);

  if (!telegramConfigured() || !status?.available) return null;

  if (status.connected) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3.5 py-2.5">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-teal-200">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          تم التوثيق
          <span className="font-normal text-ink-muted">({status.displayName ?? "حساب تيليجرام"})</span>
        </p>
        <a className="btn-ghost btn-sm !min-h-8 !px-2.5" href="/api/telegram/logout">
          إلغاء التوثيق
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[13px] text-ink-muted">
          {telegramIsRequired() ? "المشاركة تتطلب حساب تيليجرام:" : "تسجيل الدخول بتيليجرام (اختياري، يزيد مستوى التوثيق):"}
        </span>
        <button type="button" className="btn-secondary btn-sm" onClick={openPopup}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M21.9 4.3 18.7 19c-.2 1-.9 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.4.4-.9.4l.3-4.6 8.4-7.6c.4-.3-.1-.5-.6-.2L6.9 12.9 2.4 11.5c-1-.3-1-1 .2-1.4l18-6.9c.8-.3 1.5.2 1.3 1.1z" />
          </svg>
          الدخول بتيليجرام
        </button>
        <a
          href={`https://t.me/${process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME}?start=card`}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secondary btn-sm"
        >
          استقبل بطاقتك على تيليجرام
        </a>
      </div>
      <p className="text-[11px] leading-5 text-ink-faint">
        هتفتح نافذة تيليجرام صغيرة وتقفل لوحدها وترجع لنفس مكانك في الصفحة. لا نحتفظ باسمك أو رقمك — معرّف الحساب فقط لمنع التصويت مرتين.
      </p>
    </div>
  );
}

/** Small header indicator. Fetches once per page load and only when Telegram is configured. */
export function TelegramHeaderBadge() {
  const { status } = useTelegramStatus();
  if (!status?.connected) return null;
  return (
    <span className="badge-teal hidden sm:inline-flex" title="متصل بتيليجرام">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      تيليجرام
    </span>
  );
}
