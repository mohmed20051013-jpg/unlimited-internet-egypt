import { prisma } from "@/lib/db/prisma";
import { redisConfigured } from "@/lib/cache/redis";

export const dynamic = "force-dynamic";

export async function GET() {
  const checks: Record<string, string> = { app: "ok", redis: redisConfigured() ? "configured" : "memory-fallback" };
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.db = "ok";
  } catch {
    checks.db = "down";
  }
  const ok = checks.db === "ok";
  return Response.json({ ok, checks }, { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
