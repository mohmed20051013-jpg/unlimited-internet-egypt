import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { PUBLIC_TOKEN_RE } from "@/lib/security/tokens";
import { apiError, assertSameOrigin, ipHash, json, limitOr429 } from "@/lib/security/request";
import { logSecurityEvent } from "@/lib/security/events";

export const dynamic = "force-dynamic";

/** Remembers that this card was shared, so the button still says so after a refresh or a new visit. */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const limited = await limitOr429(req, "api");
  if (limited) return limited;

  const { token } = await params;
  if (!PUBLIC_TOKEN_RE.test(token)) return apiError("not_found", "البطاقة غير موجودة", 404);

  const card = await prisma.publicCard.findUnique({ where: { publicToken: token }, include: { vote: { select: { id: true, sharedAt: true } } } });
  if (!card) return apiError("not_found", "البطاقة غير موجودة", 404);

  let sharedAt = card.vote.sharedAt;
  if (!sharedAt) {
    const updated = await prisma.vote.update({ where: { id: card.vote.id }, data: { sharedAt: new Date() }, select: { sharedAt: true } }).catch(() => null);
    sharedAt = updated?.sharedAt ?? new Date();
    await logSecurityEvent({ type: "CARD_SHARED", severity: "INFO", ipHash: ipHash(req), path: "/api/cards/shared" });
  }

  const res = json({ ok: true, sharedAt: sharedAt?.toISOString() ?? null });
  res.cookies.set("uim_shared", token, { httpOnly: false, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 365 * 24 * 3600 });
  return res;
}
