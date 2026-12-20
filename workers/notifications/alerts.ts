/** Alerts a webhook when security events spike (e.g. attack indicators). Dedupes with a cooldown. */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const WINDOW_MIN = 5;
const THRESHOLDS: Record<string, number> = { TURNSTILE_FAILED: 100, ADMIN_LOGIN_FAILED: 10, VOTE_INTERNAL_ERROR: 5, DUPLICATE_VOTE: 300 };
const lastSent = new Map<string, number>();

async function notify(text: string) {
  const url = process.env.ALERT_WEBHOOK_URL;
  console.warn("[ALERT]", text);
  if (!url) return;
  await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(5000) }).catch((e) => console.error("webhook failed", e.message));
}

async function tick() {
  try {
    const since = new Date(Date.now() - WINDOW_MIN * 60_000);
    const rows = await prisma.securityEvent.groupBy({ by: ["type"], where: { createdAt: { gte: since } }, _count: { _all: true } });
    const critical = await prisma.securityEvent.count({ where: { severity: "CRITICAL", createdAt: { gte: since } } });
    for (const r of rows) {
      const limit = THRESHOLDS[r.type];
      if (limit && r._count._all >= limit && Date.now() - (lastSent.get(r.type) ?? 0) > 15 * 60_000) {
        lastSent.set(r.type, Date.now());
        await notify(`🚨 UIE: ${r._count._all} × ${r.type} in the last ${WINDOW_MIN} min`);
      }
    }
    if (critical && Date.now() - (lastSent.get("CRITICAL") ?? 0) > 15 * 60_000) {
      lastSent.set("CRITICAL", Date.now());
      await notify(`⚠️ UIE: ${critical} CRITICAL security event(s) (emergency flag change?) in the last ${WINDOW_MIN} min`);
    }
  } catch (e) {
    console.error("alert tick failed:", (e as Error).message);
  }
}

tick();
setInterval(tick, 60_000);
