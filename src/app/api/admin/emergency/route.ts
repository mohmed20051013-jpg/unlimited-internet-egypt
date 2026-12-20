import { NextResponse } from "next/server";
import { z } from "zod";
import { audit, requireAdminApi } from "@/lib/auth/admin-session";
import { setFlags } from "@/lib/cache/flags";
import { apiError, assertSameOrigin, ipHash, json, readJson } from "@/lib/security/request";
import { logSecurityEvent } from "@/lib/security/events";

export const dynamic = "force-dynamic";

const schema = z.object({ flag: z.enum(["votingOpen", "maintenance", "quarantine"]), value: z.boolean(), totp: z.string() }).strict();

export async function POST(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const raw = await readJson(req, 1024);
  if (raw instanceof NextResponse) return raw;
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return apiError("validation", "بيانات غير صالحة", 400);

  const auth = await requireAdminApi("emergency:toggle", { sensitive: true, totp: parsed.data.totp });
  if ("error" in auth) return auth.error;

  const flags = await setFlags({ [parsed.data.flag]: parsed.data.value }, auth.admin.id);
  await audit(auth.admin.id, "emergency_flag_changed", { type: "flag", id: parsed.data.flag }, { value: parsed.data.value }, ipHash(req));
  await logSecurityEvent({ type: "EMERGENCY_FLAG_CHANGED", severity: "CRITICAL", ipHash: ipHash(req), detail: { flag: parsed.data.flag, value: parsed.data.value, by: auth.admin.email } });
  return json({ ok: true, flags });
}
