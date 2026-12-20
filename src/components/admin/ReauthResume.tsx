"use client";

import { useEffect, useState } from "react";

type Pending = { url: string; method: string; json?: unknown; at: number };

/**
 * After the admin confirms with Telegram, the action they were trying to do is replayed here,
 * so the sensitive operation finishes without them having to find the button again.
 */
export function ReauthResume() {
  const [state, setState] = useState<"idle" | "running" | "done" | "failed">("idle");

  useEffect(() => {
    let pending: Pending | null = null;
    try {
      const raw = sessionStorage.getItem("uim_pending_action");
      if (!raw) return;
      pending = JSON.parse(raw) as Pending;
      sessionStorage.removeItem("uim_pending_action");
    } catch {
      return;
    }
    if (!pending || Date.now() - pending.at > 10 * 60 * 1000) return;
    setState("running");
    void (async () => {
      try {
        const res = await fetch(pending!.url, {
          method: pending!.method,
          cache: "no-store",
          headers: { "X-Requested-With": "uie", ...(pending!.json !== undefined ? { "Content-Type": "application/json" } : {}) },
          body: pending!.json !== undefined ? JSON.stringify(pending!.json) : undefined
        });
        setState(res.ok ? "done" : "failed");
        if (res.ok) setTimeout(() => location.reload(), 700);
      } catch {
        setState("failed");
      }
    })();
  }, []);

  if (state === "idle") return null;
  const text =
    state === "running"
      ? "جارٍ إتمام العملية بعد تأكيد تيليجرام…"
      : state === "done"
        ? "تم التأكيد وإتمام العملية."
        : "تم التأكيد، لكن العملية لم تكتمل. جرّبها مرة أخرى.";
  return (
    <div role="status" className={`rounded-xl border px-4 py-3 text-[13px] ${state === "failed" ? "border-danger-border bg-danger-bg text-danger" : "border-teal-500/40 bg-teal-500/10 text-teal-200"}`}>
      {text}
    </div>
  );
}
