"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SITE_NAME } from "@/lib/constants";
import { TelegramHeaderBadge } from "@/components/auth/TelegramLogin";

const NAV = [
  { href: "/", label: "الرئيسية" },
  { href: "/vote", label: "شارك" },
  { href: "/statistics", label: "الإحصائيات" },
  { href: "/participants", label: "المشاركون" },
  { href: "/about", label: "عن الاستطلاع" }
] as const;

function Brand() {
  return (
    <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-lg" aria-label={`${SITE_NAME} — الصفحة الرئيسية`}>
      {/* Plain <img>: the mark is a fixed-size asset, so the image optimizer adds a round trip for nothing. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.png" alt="" width={40} height={37} className="h-10 w-auto shrink-0" decoding="async" />
      <span className="truncate font-display text-[15px] font-bold leading-tight text-ink sm:text-base">{SITE_NAME}</span>
    </Link>
  );
}

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  // Close on navigation (a link inside the panel was chosen, or the route changed by other means).
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Move focus into the panel so keyboard users land on the first link.
    panelRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-subtle bg-navy-950/95 backdrop-blur-md">
      <div className="container-page flex h-16 items-center justify-between gap-3">
        <Brand />

        <nav aria-label="التنقل الرئيسي" className="hidden items-center gap-1 lg:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive(item.href) ? "bg-white/[0.07] text-ink" : "text-ink-muted hover:bg-white/5 hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <TelegramHeaderBadge />
          <Link href="/vote" className="btn-primary btn-sm hidden sm:inline-flex">
            شارك في الاستطلاع
          </Link>
          <button
            ref={buttonRef}
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={panelId}
            aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
            className="btn-secondary btn-sm !px-3 lg:hidden"
          >
            <span className="sr-only">{open ? "إغلاق القائمة" : "فتح القائمة"}</span>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open && mounted && createPortal(
        <>
          <div className="fixed inset-0 top-16 z-40 bg-navy-950/80 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            ref={panelRef}
            id={panelId}
            className="fixed inset-x-0 top-16 z-50 max-h-[calc(100dvh-4rem)] animate-fade-in overflow-y-auto border-b border-strong bg-navy-900 px-4 pb-5 pt-3 shadow-pop lg:hidden"
          >
            <nav aria-label="التنقل الرئيسي (الهاتف)" className="flex flex-col">
              {NAV.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={`flex min-h-[48px] items-center rounded-xl px-3 text-[15px] font-medium ${
                    isActive(item.href) ? "bg-white/[0.07] text-ink" : "text-ink-muted hover:bg-white/5 hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
              <Link href="/privacy" className="flex min-h-[48px] items-center rounded-xl px-3 text-[15px] font-medium text-ink-muted hover:bg-white/5 hover:text-ink">
                سياسة الخصوصية
              </Link>
            </nav>
            <Link href="/vote" className="btn-primary mt-3 w-full">
              شارك في الاستطلاع
            </Link>
          </div>
        </>,
        document.body
      )}
    </header>
  );
}
