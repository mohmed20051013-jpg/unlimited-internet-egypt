"use client";
import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { MemberCard, type MemberCardProps } from "./MemberCard";
import { PhoneVerify } from "./PhoneVerify";
import { HASHTAG } from "@/lib/constants";

type Props = { card: MemberCardProps; token: string; shareUrl: string; canVerifyPhone: boolean; verified: boolean };

export function CardActions({ card, token, shareUrl, canVerifyPhone, verified }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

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
      const data: ShareData = { title: "إنترنت غير محدود في مصر", text: HASHTAG, url: shareUrl };
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ ...data, files: [file] });
      else if (navigator.share) await navigator.share(data);
      else setMsg("المشاركة المباشرة غير مدعومة في هذا المتصفح. استخدم الأزرار أدناه.");
    } catch (e) {
      if ((e as DOMException).name !== "AbortError") setMsg("تعذرت المشاركة.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setMsg("تم نسخ الرابط");
    } catch {
      setMsg("تعذر النسخ. انسخ الرابط يدوياً: " + shareUrl);
    }
  }

  const text = encodeURIComponent(`شاركت في حملة «إنترنت غير محدود في مصر» ${HASHTAG}`);
  const u = encodeURIComponent(shareUrl);
  const links = [
    { name: "فيسبوك", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { name: "X", href: `https://twitter.com/intent/tweet?text=${text}&url=${u}` },
    { name: "واتساب", href: `https://wa.me/?text=${text}%20${u}` },
    { name: "تليجرام", href: `https://t.me/share/url?url=${u}&text=${text}` }
  ];

  return (
    <div className="flex flex-col items-center gap-8">
      <div className="max-w-full overflow-x-auto"><MemberCard ref={ref} {...card} /></div>

      <div className="flex flex-wrap justify-center gap-3">
        <button className="btn-primary" disabled={busy} onClick={() => download(3)}>تحميل PNG (3x)</button>
        <button className="btn-secondary" disabled={busy} onClick={() => download(2)}>تحميل PNG (2x)</button>
        <button className="btn-secondary" disabled={busy} onClick={nativeShare}>مشاركة</button>
        <button className="btn-secondary" onClick={copy}>نسخ رابط البطاقة</button>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {links.map((l) => (
          <a key={l.name} className="btn-secondary" href={l.href} target="_blank" rel="noopener noreferrer">{l.name}</a>
        ))}
      </div>
      <p role="status" className="min-h-6 text-sm text-teal-200">{msg}</p>
      <p className="max-w-md text-center text-xs text-ink-faint">مشاركة البطاقة تثبت صحة سجل المشاركة فقط، ولا تثبت هوية صاحبها.</p>

      {canVerifyPhone && !verified && <PhoneVerify token={token} />}
    </div>
  );
}
