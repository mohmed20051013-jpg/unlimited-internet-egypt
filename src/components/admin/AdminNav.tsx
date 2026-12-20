"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export type NavItem = { href: string; label: string };

export function AdminNav({ items, email, role, logout }: { items: NavItem[]; email: string; role: string; logout: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  useEffect(() => setOpen(false), [pathname]);

  return (
    <header className="sticky top-0 z-30 border-b border-subtle bg-navy-950/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/admin" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-teal-400" />
            لوحة الإدارة
          </Link>
          <span className="hidden text-[11px] text-ink-faint sm:inline">{role}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden max-w-[220px] truncate text-[11px] text-ink-faint sm:inline" dir="ltr">{email}</span>
          <div className="hidden sm:block">{logout}</div>
          <button
            type="button"
            className="btn-secondary btn-sm !px-3 lg:hidden"
            aria-expanded={open}
            aria-controls="admin-nav-panel"
            onClick={() => setOpen((v) => !v)}
          >
            <span className="sr-only">{open ? "إغلاق القائمة" : "فتح القائمة"}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      <nav aria-label="أقسام لوحة الإدارة" className="hidden border-t border-subtle lg:block">
        <ul className="mx-auto flex max-w-7xl flex-wrap gap-1 px-4 py-1.5 sm:px-6">
          {items.map((i) => (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active(i.href) ? "page" : undefined}
                className={`inline-flex min-h-9 items-center rounded-lg px-3 text-[13px] font-medium transition-colors ${
                  active(i.href) ? "bg-teal-500/12 text-teal-200" : "text-ink-muted hover:bg-white/5 hover:text-ink"
                }`}
              >
                {i.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {open && (
        <nav id="admin-nav-panel" aria-label="أقسام لوحة الإدارة (الهاتف)" className="animate-fade-in border-t border-strong bg-navy-900 px-4 py-3 shadow-pop lg:hidden">
          <ul className="grid gap-1">
            {items.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  aria-current={active(i.href) ? "page" : undefined}
                  className={`flex min-h-[44px] items-center rounded-lg px-3 text-sm font-medium ${
                    active(i.href) ? "bg-teal-500/12 text-teal-200" : "text-ink-muted hover:bg-white/5"
                  }`}
                >
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-subtle pt-3">
            <span className="truncate text-[11px] text-ink-faint" dir="ltr">{email}</span>
            {logout}
          </div>
        </nav>
      )}
    </header>
  );
}
