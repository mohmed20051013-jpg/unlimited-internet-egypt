import { NextResponse } from "next/server";
import { getCardByToken } from "@/lib/services/cards";
import { putCardImage } from "@/lib/services/card-image-store";
import { assertSameOrigin, apiError, limitOr429 } from "@/lib/security/request";

export const dynamic = "force-dynamic";

/** Stores the card PNG the voter's browser just rendered (used as the bot's photo). */
export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const limited = await limitOr429(req, "api");
  if (limited) return limited;

  const { token } = await params;
  const card = await getCardByToken(token);
  if (!card) return apiError("not_found", "البطاقة غير موجودة", 404);

  const body = await req.text();
  const b64 = body.startsWith("data:image/png;base64,") ? body.slice("data:image/png;base64,".length) : body;
  if (!b64 || b64.length > 1_600_000) return apiError("bad_image", "الصورة غير صالحة", 400);
  await putCardImage(token, b64);
  return NextResponse.json({ ok: true });
}
