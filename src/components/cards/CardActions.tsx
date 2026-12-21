"use client";
import { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { MemberCard, type MemberCardProps } from "./MemberCard";
import { PhoneVerify } from "./PhoneVerify";
import { HASHTAG, SHARE_TEXT, SITE_NAME } from "@/lib/constants";

type Props = { card: MemberCardProps; token: string; shareUrl: string; canVerifyPhone: boolean; verified: boolean; shared: boolean };

export function CardActions({ card, token, shareUrl, canVerifyPhone, verified, shared: sharedInitially }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [shared, setShared] = useState(sharedInitially);
  /**
   * Renders this card once in the voter's own browser and hands it to the server, so the bot can
   * send the card image. Runs once per session; the server sends at most one message per card.
   */
  useEffect(() => {
    const key = `uim:cardimg:${token}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    void (async () => {
      try {
        const dataUrl = await render(2);
        const saved = await fetch(`/api/cards/${token}/card-image`, { method: "POST", headers: { "Content-Type": "text/plain", "x-requested-with": "uie" }, body: dataUrl });
        if (saved.ok) await fetch(`/api/cards/${token}/notify`, { method: "POST", headers: { "x-requested-with": "uie" } });
      } catch {
        /* the card still works without the bot message */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const wrapRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);

  /** Fits the fixed 360x480 card inside narrow phones (320px) instead of letting it scroll sideways.
      The scale lives on a wrapper, never on the card node, so the PNG export stays 360x480 at 2x/3x. */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setFit(Math.min(1, el.clientWidth / 360));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Records the first share on the server so the button stays "shared" after a refresh or a new visit. */
  async function markShared() {
    if (shared) return;
    setShared(true);
    try {
      await fetch(`/api/cards/${token}/shared`, { method: "POST", headers: { "x-requested-with": "uie" } });
    } catch {
      /* the local state still shows it; the server records it on the next share */
    }
  }

  async function render(scale: 2 | 3): Promise<string> {
    if (!ref.current) throw new Error("no node");
    // Two passes work around a known html-to-image issue where fonts/images load late on the first render.
    // Explicit width/height/canvas size: without them the clone is laid out at the wrapper's width and the
    // output is scaled, which pushed the text past the card edges.
    const opts = { pixelRatio: 1, cacheBust: true, width: 360, height: 480, style: { transform: "none", margin: "0", boxShadow: "none" } };
    await toPng(ref.current, opts);
    return toPng(ref.current, { ...opts, pixelRatio: scale });
  }

  async function download(scale: 2 | 3) {
    setBusy(true);
    setMsg(null);
    try {
      const url = await render(scale);
      const a = document.createElement("a");
      a.href = url;
      a.download = `uie-card-${card.serial ?? token.slice(0, 6)}@${scale}x.png`;
      a.click();
    } catch {
      setMsg("تعذر إنشاء الصورة. جرّب متصفحاً آخر.");
    } finally {
      setBusy(false);
    }
  }

  async function nativeShare() {
    setBusy(true);
    setMsg(null);
    try {
      const dataUrl = await render(2);
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], "uie-card.png", { type: "image/png" });
      const data: ShareData = { title: SITE_NAME, text: shareBody, url: shareUrl };
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ ...data, files: [file] });
      else if (navigator.share) await navigator.share(data);
      else {
        setMsg("المشاركة المباشرة غير مدعومة في هذا المتصفح. استخدم الأزرار أدناه.");
        return;
      }
      setMsg("تمت المشاركة بنجاح");
      void markShared();
    } catch (e) {
      if ((e as DOMException).name !== "AbortError") setMsg("تعذرت المشاركة.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${shareBody}\n${shareUrl}`);
      setMsg("تم نسخ النص والرابط");
      void markShared();
    } catch {
      setMsg("تعذر النسخ. انسخ النص يدوياً: " + shareBody + " " + shareUrl);
    }
  }

  const shareBody = `${SHARE_TEXT} ${HASHTAG}`;
  const text = encodeURIComponent(shareBody);
  const u = encodeURIComponent(shareUrl);
  const links = [
    { name: "فيسبوك", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { name: "X", href: `https://twitter.com/intent/tweet?text=${text}&url=${u}` },
    { name: "واتساب", href: `https://wa.me/?text=${text}%20${u}` },
    { name: "تليجرام", href: `https://t.me/share/url?url=${u}&text=${text}` }
  ];

  return (
    <div className="flex flex-col items-center gap-8">
      <div ref={wrapRef} style={{ width: "100%", maxWidth: 360 }}>
        <div style={{ width: 360 * fit, height: 480 * fit, margin: "0 auto" }}>
          <div style={{ width: 360, height: 480, transform: `scale(${fit})`, transformOrigin: "top left" }}>
            <MemberCard ref={ref} {...card} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        <button className="btn-primary" disabled={busy} onClick={() => download(3)}>تحميل بجودة عالية</button>
        <button className="btn-secondary" disabled={busy} onClick={() => download(2)}>تحميل</button>
        <button className={`btn-secondary${shared ? " !border-teal-500/50 !text-teal-200" : ""}`} disabled={busy} onClick={nativeShare}>
          {shared ? "تمت المشاركة ✓" : "مشاركة"}
        </button>
        <button className="btn-secondary" onClick={copy}>{shared ? "نسخ النص مرة أخرى" : "نسخ النص والرابط"}</button>
      </div>
      {process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME && (
        <a
          href={`https://t.me/${process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME}?start=card`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[13px] font-semibold text-teal-200 underline decoration-teal-500/40 underline-offset-4"
        >
          استقبل بطاقتك على تيليجرام — ابدأ البوت
        </a>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        {links.map((l) => (
          <a
            key={l.name}
            className="btn-secondary"
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              void markShared();
              setMsg(`تمت المشاركة بنجاح عبر ${l.name}`);
            }}
          >
            {l.name}
          </a>
        ))}
      </div>
      {shared && (
        <p className="inline-flex items-center gap-2 rounded-full border border-teal-500/40 bg-teal-500/10 px-3 py-1 text-[13px] font-semibold text-teal-200">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          تمت المشاركة بنجاح
        </p>
      )}
      <p role="status" className="min-h-6 text-sm text-teal-200">{msg}</p>
      <p className="max-w-md text-center text-xs text-ink-faint">مشاركة البطاقة تثبت صحة سجل المشاركة فقط، ولا تثبت هوية صاحبها.</p>

      {canVerifyPhone && !verified && <PhoneVerify token={token} />}
    </div>
  );
}
