import type { ReactNode } from "react";

export function StatusMessage({ tone = "info", children, live = "polite" }: { tone?: "info" | "success" | "error" | "warn"; children: ReactNode; live?: "polite" | "assertive" }) {
  const styles = {
    info: "border-strong bg-white/[0.04] text-ink-muted",
    success: "border-success-border bg-success-bg text-success",
    error: "border-danger-border bg-danger-bg text-danger",
    warn: "border-warn-border bg-warn-bg text-warn"
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} aria-live={live} className={`flex items-start gap-2 rounded-xl border px-3.5 py-3 text-[13px] leading-6 ${styles}`}>
      <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-strong px-6 py-12 text-center">
      <p className="text-sm font-semibold text-ink">{title}</p>
      {body && <p className="max-w-sm text-[13px] leading-6 text-ink-muted">{body}</p>}
      {action}
    </div>
  );
}

export function Spinner({ label = "جارٍ التحميل" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ink-muted">
      <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ink-faint border-t-transparent" />
      <span>{label}</span>
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-white/[0.06] ${className}`} aria-hidden="true" />;
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "teal" | "gold" | "warn" | "danger" | "success"; children: ReactNode }) {
  const cls = {
    neutral: "badge-neutral",
    teal: "badge-teal",
    gold: "badge-gold",
    warn: "badge-warn",
    danger: "badge-danger",
    success: "badge-success"
  }[tone];
  return <span className={cls}>{children}</span>;
}
