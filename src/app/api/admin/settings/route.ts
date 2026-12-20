import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { audit, requireAdminApi } from "@/lib/auth/admin-session";
import { apiError, assertSameOrigin, ipHash, json, readJson } from "@/lib/security/request";

export const dynamic = "force-dynamic";

const schema = z.object({ type: z.enum(["governorate", "category"]), id: z.number().int().positive(), active: z.boolean(), totp: z.string() }).strict();

/** Admins can enable/disable options in the form. They can never change recorded answers or counts. */
export async function PATCH(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const raw = await readJson(req, 1024);
  if (raw instanceof NextResponse) return raw;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return apiError("validation", "بيانات غير صالحة", 400);

  const auth = await requireAdminApi("settings:manage", { sensitive: true, totp: parsed.data.totp });
  if ("error" in auth) return auth.error;

  const where = { id: parsed.data.id };
  const data = { active: parsed.data.active };
  try {
    if (parsed.data.type === "governorate") await prisma.governorate.update({ where, data });
    else await prisma.category.update({ where, data });
  } catch {
    return apiError("not_found", "غير موجود", 404);
  }
  await audit(auth.admin.id, "option_toggled", { type: parsed.data.type, id: String(parsed.data.id) }, { active: parsed.data.active }, ipHash(req));
  return json({ ok: true });
}
