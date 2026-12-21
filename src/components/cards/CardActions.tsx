"use client";
import { useEffect, useRef, useState } from "react";
import { toPng } from "html-to-image";
import { type MemberCardProps } from "./MemberCard";
import { ScaledCard } from "./ScaledCard";
import { PhoneVerify } from "./PhoneVerify";
import { HASHTAG, SHARE_TEXT, SITE_NAME } from "@/lib/constants";

type Props = { card: MemberCardProps; token: string; shareUrl: string; canVerifyPhone: boolean; verified: boolean; shared: boolean };

export function CardActions({ card, token, shareUrl, canVerifyPhone, verified, shared: sharedInitially }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [botBlocked, setBotBlocked] = useState(false);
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
        if (saved.ok) {
          const n = await fetch(`/api/cards/${token}/notify`, { method: "POST", headers: { "x-requested-with": "uie" } });
          const sent = (await n.json().catch(() => null)) as { ok?: boolean; result?: { sent?: boolean; errorCode?: number; description?: string } } | null;
          // "chat not found": the bot cannot message this account until they press Start themselves.
          if (sent && sent.ok === false && /chat not found/i.test(sent.result?.description ?? "")) setBotBlocked(true);
        }
      } catch {
        /* the card still works without the bot message */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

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
      <ScaledCard ref={ref} card={card} max={480} />

      <div className="flex flex-wrap justify-center gap-3">
        <button className="btn-primary" disabled={busy} onClick={() => download(3)}>تحميل بجودة عالية</button>
        <button className="btn-secondary" disabled={busy} onClick={() => download(2)}>تحميل</button>
        <button className={`btn-secondary${shared ? " !border-teal-500/50 !text-teal-200" : ""}`} disabled={busy} onClick={nativeShare}>
          {shared ? "تمت المشاركة ✓" : "مشاركة"}
        </button>
        <button className="btn-secondary" onClick={copy}>{shared ? "نسخ النص مرة أخرى" : "نسخ النص والرابط"}</button>
      </div>
      {process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME && (
        botBlocked ? (
          <div className="w-full max-w-md rounded-xl border border-warn-border bg-warn-bg p-4 text-center">
            <p className="flex items-center justify-center gap-2 text-[14px] font-bold text-ink">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#FBBF24" aria-hidden="true">
                <path d="M21.9 4.3 18.7 19c-.2 1-.9 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.4.4-.9.4l.3-4.6 8.4-7.6c.4-.3-.1-.5-.6-.2L6.9 12.9 2.4 11.5c-1-.3-1-1 .2-1.4l18-6.9c.8-.3 1.5.2 1.3 1.1z" />
              </svg>
              البوت مش قادر يبعتلك البطاقة
            </p>
            <p className="mt-1.5 text-[13px] leading-6 text-ink-muted">
              تيليجرام مش بيسمح لأي بوت يبعت لك قبل ما تبدأ المحادثة بنفسك. افتح البوت واضغط «Start» مرة واحدة، وبعدها هتوصلك البطاقة.
            </p>
            <a
              href={`https://t.me/${process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME}?start=card`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary btn-sm mt-3"
            >
              افتح @{process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME} واضغط Start
            </a>
          </div>
        ) : (
          <a
            href={`https://t.me/${process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME}?start=card`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary btn-sm"
          >
            استقبل بطاقتك على تيليجرام
          </a>
        )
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
