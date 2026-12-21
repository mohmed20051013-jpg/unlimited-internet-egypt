import { HASHTAG } from "@/lib/constants";
import { forwardRef } from "react";

export type MemberCardProps = {
  name: string;
  governorate: string;
  serial: number | null;
  stanceText: string;
  status: "RECEIVED" | "AUTO_VERIFIED" | "VERIFIED" | "UNDER_REVIEW" | "REJECTED" | "SAMPLE";
  dateText: string;
  qrDataUrl?: string;
  telegramVerified?: boolean;
};

const TEAL = "#2DD4BF";
const TEAL_DIM = "#14B8A6";
const GOLD = "#C9A54A";
const INK = "#F5F8FB";

/** Circuit traces: orthogonal runs with 45° bends, nodes and pads. Drawn once, reused by the PNG export. */
const TRACES: string[] = [
  "M-10 62h74l22 22h52l20-20h60l24 24h108",
  "M-10 92h48l20 20h96l22-22h74l26 26h90",
  "M-10 122h96l18 18h64l24-24h116l18 18h64",
  "M-10 150h60l16 16h84l26-26h84l22 22h88",
  "M-10 176h108l18 18h58l24-24h130",
  "M64 -6v40l18 18v34",
  "M150 -6v52l-16 16v26",
  "M236 -6v34l20 20v22",
  "M312 -6v56l-18 18v18",
  "M96 186v-30l16-16",
  "M204 186v-26l-18-18",
  "M286 186v-34l16-16"
];
const NODES: [number, number][] = [[64, 84], [148, 84], [226, 64], [252, 88], [104, 122], [176, 140], [212, 122], [96, 166], [158, 176], [276, 118], [300, 150], [64, 100], [326, 96]];
const PADS: [number, number][] = [[118, 60], [196, 148], [262, 62], [40, 160], [318, 176]];

export const MemberCard = forwardRef<HTMLDivElement, MemberCardProps>(function MemberCard(p, ref) {
  const verified = p.status === "VERIFIED";
  const nameFontSize = Math.max(12, Math.min(20, Math.floor(300 / (Math.max(p.name.length, 1) * 0.62))));
  const label = (t: string) => <span style={{ color: TEAL, fontWeight: 700 }}>{t} </span>;
  return (
    <div
      ref={ref}
      dir="rtl"
      style={{
        width: 360,
        height: 480,
        background: "linear-gradient(160deg, #0C1B2E 0%, #081221 62%, #060E1A 100%)",
        borderRadius: 26,
        position: "relative",
        overflow: "hidden",
        fontFamily: "var(--font-body), sans-serif",
        boxShadow: "0 0 0 1px rgba(45,212,191,0.18), 0 24px 60px -24px rgba(0,0,0,0.7)"
      }}
    >
      <div dir="ltr" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "30px 30px 0" }}>
        {/* Plain <img> with explicit sizes: the image optimizer's srcset is what made the PNG
            export draw the wrong mark inside the clone. Fixed geometry needs no optimizer. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark-wifi.png" alt="" width={76} height={82} style={{ filter: "drop-shadow(0 0 10px rgba(45,212,191,.35))" }} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark-pyramids.png" alt="" width={152} height={75} />
      </div>

      <svg viewBox="0 0 360 192" width="360" height="192" style={{ position: "absolute", bottom: 0, left: 0 }} aria-hidden>
        <defs>
          <linearGradient id="fade2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#081221" stopOpacity="1" />
            <stop offset="26%" stopColor="#081221" stopOpacity="0" />
          </linearGradient>
          <filter id="glow2" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g fill="none" stroke={TEAL_DIM} strokeWidth="1" opacity=".7" filter="url(#glow2)">
          {TRACES.map((d, i) => (
            <path key={i} d={d} strokeOpacity={i % 3 === 0 ? 0.8 : 0.45} />
          ))}
        </g>
        <g fill={TEAL}>
          {NODES.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="2.2" opacity=".85" />
          ))}
        </g>
        <g fill="none" stroke={GOLD} strokeWidth="1" opacity=".55">
          {PADS.map(([x, y], i) => (
            <rect key={i} x={x} y={y} width="6" height="6" rx="1.5" />
          ))}
        </g>
        <rect x="0" y="0" width="360" height="56" fill="url(#fade2)" />
      </svg>

      <div style={{ position: "absolute", top: 130, right: 30, left: 30, color: INK, fontSize: 20, lineHeight: 1.95, textAlign: "right" }}>
        {/* The name is printed in full, never clipped: long names shrink to stay on one line. */}
        <div style={{ whiteSpace: "nowrap", fontSize: nameFontSize }}>{label("الاسم:")}{p.name}</div>
        <div>{label("المحافظة:")}{p.governorate}</div>
        <div>{label("الترتيب:")}<span dir="ltr">{p.serial === null ? "—" : `#${p.serial.toLocaleString("en-US")}`}</span></div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {verified && (
            <svg width="24" height="24" viewBox="0 0 24 24" aria-label="موثق برقم هاتف" role="img">
              <path d="M12 1.8l2.6 2 3.3-.2 1 3.1 2.7 1.9-1 3.1 1 3.1-2.7 1.9-1 3.1-3.3-.2-2.6 2-2.6-2-3.3.2-1-3.1-2.7-1.9 1-3.1-1-3.1 2.7-1.9 1-3.1 3.3.2z" fill={TEAL} />
              <path d="M8 12.3l2.8 2.8L16.2 9.5" stroke="#081221" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
          <span>{label("الحالة:")}{p.stanceText}</span>
        </div>
        {p.telegramVerified ? (
          <div style={{ display: "inline-flex", alignItems: "center", gap: 5, marginTop: 4, padding: "2px 8px", borderRadius: 999, background: "rgba(45,212,191,0.14)", border: "1px solid rgba(45,212,191,0.4)" }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill={TEAL} aria-hidden="true">
              <path d="M21.9 4.3 18.7 19c-.2 1-.9 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.4.4-.9.4l.3-4.6 8.4-7.6c.4-.3-.1-.5-.6-.2L6.9 12.9 2.4 11.5c-1-.3-1-1 .2-1.4l18-6.9c.8-.3 1.5.2 1.3 1.1z" />
            </svg>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: TEAL }}>موثّقة عبر تيليجرام</span>
          </div>
        ) : (
          !verified &&
          p.status !== "SAMPLE" && (
            <div style={{ fontSize: 13, color: "rgba(245,248,251,.6)", lineHeight: 1.5, marginTop: 2 }}>
              {p.status === "UNDER_REVIEW" ? "المشاركة قيد المراجعة" : p.status === "REJECTED" ? "غير محتسبة" : "مشاركة مسجّلة · غير موثّقة"}
            </div>
          )
        )}
      </div>

      {p.qrDataUrl && (
        <div style={{ position: "absolute", left: 24, bottom: 24, background: "#FFFFFF", borderRadius: 12, padding: 8, border: "1px solid rgba(255,255,255,.7)", boxShadow: "0 8px 22px rgba(0,0,0,.5)" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.qrDataUrl} alt="رمز التحقق من البطاقة" width={76} height={76} />
        </div>
      )}
      <div
        style={{
          position: "absolute",
          right: 24,
          bottom: 24,
          width: 200,
          boxSizing: "border-box",
          background: "rgba(6,14,26,.94)",
          border: "1px solid rgba(45,212,191,.25)",
          borderRadius: 10,
          padding: "8px 10px",
          textAlign: "right"
        }}
      >
        <div style={{ color: "rgba(245,248,251,.8)", fontSize: 12, lineHeight: 1.4 }}>{p.dateText}</div>
        <div style={{ color: TEAL, fontSize: 13, fontWeight: 700, lineHeight: 1.5, marginTop: 2, whiteSpace: "nowrap" }}>{HASHTAG}</div>
      </div>
    </div>
  );
});
