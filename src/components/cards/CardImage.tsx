/** The card as a satori element tree, used by the PNG route the Telegram bot sends. */
export function CardImage(p: {
  name: string;
  governorate: string;
  serial: number | null;
  stance: string;
  date: string;
  qr: string;
  hashtag: string;
  siteName: string;
  fontFamily: string;
}) {
  const label = (t: string) => <span style={{ color: "#2DD4BF" }}>{t} </span>;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "linear-gradient(160deg, #0C1B2E 0%, #081221 62%, #060E1A 100%)",
        padding: 56,
        direction: "rtl",
        fontFamily: p.fontFamily,
        color: "#F5F8FB"
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 30, color: "#C9A54A", marginBottom: 8 }}>{p.siteName}</div>
        <div style={{ fontSize: 22, color: "rgba(245,248,251,.7)" }}>بطاقة مشاركة</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", fontSize: 34, lineHeight: 1.9 }}>
        <div style={{ display: "flex", flexDirection: "row" }}>{label("الاسم:")}{p.name}</div>
        <div style={{ display: "flex", flexDirection: "row" }}>{label("المحافظة:")}{p.governorate}</div>
        <div style={{ display: "flex", flexDirection: "row" }}>{label("الترتيب:")}{p.serial === null ? "—" : `#${p.serial}`}</div>
        <div style={{ display: "flex", flexDirection: "row" }}>{label("الحالة:")}{p.stance}</div>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between" }}>
        <img src={p.qr} width={260} height={260} style={{ background: "#fff", borderRadius: 8 }} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", fontSize: 24 }}>
          <div style={{ color: "rgba(245,248,251,.8)" }}>{p.date}</div>
          <div style={{ color: "#2DD4BF", marginTop: 8 }}>{p.hashtag}</div>
        </div>
      </div>
    </div>
  );
}
