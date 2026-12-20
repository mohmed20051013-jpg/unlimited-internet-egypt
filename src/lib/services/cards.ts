import QRCode from "qrcode";
import { prisma } from "../db/prisma";
import { env } from "../env";
import { PUBLIC_TOKEN_RE } from "../security/tokens";

export type CardData = {
  token: string;
  serial: number;
  name: string | null;
  governorateAr: string;
  status: "RECEIVED" | "AUTO_VERIFIED" | "VERIFIED" | "UNDER_REVIEW" | "REJECTED";
  stance: "SUPPORT" | "OPPOSE" | "UNSURE";
  createdAt: Date;
  showName: boolean;
  telegramVerified: boolean;
  sharedAt: Date | null;
};

export async function getCardByToken(token: string): Promise<CardData | null> {
  if (!PUBLIC_TOKEN_RE.test(token)) return null;
  const card = await prisma.publicCard.findUnique({
    where: { publicToken: token },
    include: { vote: { include: { governorate: true } } }
  });
  if (!card) return null;
  const v = card.vote;
  return {
    token,
    serial: v.serial,
    name: v.displayName,
    governorateAr: v.governorate.nameAr,
    status: v.status,
    stance: v.stance,
    createdAt: v.createdAt,
    showName: v.showNameInGallery,
    telegramVerified: !!v.telegramId,
    sharedAt: v.sharedAt
  };
}

export const verifyUrl = (token: string) => `${env().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")}/verify/${token}`;

export async function qrDataUrl(token: string): Promise<string> {
  return QRCode.toDataURL(verifyUrl(token), { margin: 1, width: 360, errorCorrectionLevel: "M", color: { dark: "#0B0C10", light: "#F3E5AB" } });
}

/** What the card says about the stance. Only SUPPORT gets the official wording. */
export function stanceLine(s: CardData["stance"]): string {
  return s === "SUPPORT" ? "مؤيد لإنترنت غير محدود" : "مشارك في الاستطلاع";
}
