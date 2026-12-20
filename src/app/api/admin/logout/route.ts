import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";
import { ADMIN_COOKIE, audit, getAdmin } from "@/lib/auth/admin-session";
import { assertSameOrigin, ipHash, json } from "@/lib/security/request";
import { sha256Hex } from "@/lib/security/tokens";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const originErr = assertSameOrigin(req);
  if (originErr) return originErr;
  const admin = await getAdmin();
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (token) await prisma.adminSession.deleteMany({ where: { tokenHash: sha256Hex(token) } });
  if (admin) await audit(admin.id, "logout", { type: "admin", id: admin.id }, undefined, ipHash(req));
  const res = json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
