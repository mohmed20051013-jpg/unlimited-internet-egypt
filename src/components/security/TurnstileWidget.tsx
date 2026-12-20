"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};
declare global {
  interface Window { turnstile?: TurnstileApi; __turnstileLoading?: Promise<void> }
}

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  window.__turnstileLoading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("turnstile load failed"));
    document.head.appendChild(s); // allowed by CSP 'strict-dynamic' (inserted by a nonce-trusted script)
  });
  return window.__turnstileLoading;
}

/** If the script never arrives the challenge would sit there empty and the visitor could not submit. */
const LOAD_TIMEOUT_MS = 12_000;

/** Cloudflare Turnstile. The token is useless on its own: the server re-verifies it with the secret key. `resetKey` forces a fresh challenge. */
export function TurnstileWidget({ onToken, resetKey = 0 }: { onToken: (t: string | null) => void; resetKey?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const id = useRef<string | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    window.__turnstileLoading = undefined; // the cached promise rejected; a retry must fetch the script again
    onToken(null);
    setFailed(false);
    setAttempt((n) => n + 1);
  }, [onToken]);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    const timer = setTimeout(() => {
      if (!cancelled) { onToken(null); setFailed(true); }
    }, LOAD_TIMEOUT_MS);

    loadScript()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile) return;
        clearTimeout(timer);
        id.current = window.turnstile.render(box.current, {
          sitekey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
          theme: "dark",
          language: "ar",
          callback: (t: string) => { setFailed(false); onToken(t); },
          "expired-callback": () => onToken(null),
          "error-callback": () => { onToken(null); setFailed(true); }
        });
      })
      .catch(() => {
        if (cancelled) return;
        clearTimeout(timer);
        onToken(null);
        setFailed(true);
      });

    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, attempt]);

  return (
    <div>
      {/* fixed height: the submit button must not jump when the widget paints */}
      <div ref={box} className="flex min-h-[78px] items-center justify-center" aria-label="التحقق من أنك لست روبوتاً" />
      {failed && (
        <div role="alert" className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          <p>تعذر تحميل التحقق من أنك لست روبوتاً. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة.</p>
          <button type="button" onClick={retry} className="btn-ghost mt-3">إعادة المحاولة</button>
        </div>
      )}
    </div>
  );
}
