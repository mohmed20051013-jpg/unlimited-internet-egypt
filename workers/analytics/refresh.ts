/**
 * Background worker (run as its own process/container; scale to exactly 1 replica or add a lock).
 *  - every 10 s: recompute the statistics cube → aggregated_statistics + Redis (keeps visitors off the votes table)
 *  - every 60 s: promote stale RECEIVED votes (process died between stage 1 and 2) using the risk score saved at creation
 */
import { PrismaClient } from "@prisma/client";
import { refreshStatsSnapshot } from "../../src/lib/services/stats";
import { REVIEW_THRESHOLD } from "../../src/lib/security/risk";

const prisma = new PrismaClient();
let running = false;

async function statsTick() {
  if (running) return;
  running = true;
  try {
    const p = await refreshStatsSnapshot();
    console.log(new Date().toISOString(), "stats refreshed, counted =", p.totals.counted);
  } catch (e) {
    console.error("stats refresh failed:", (e as Error).message);
  } finally {
    running = false;
  }
}

async function sweepStaleReceived() {
  try {
    const cutoff = new Date(Date.now() - 2 * 60_000);
    const stale = await prisma.vote.findMany({ where: { status: "RECEIVED", createdAt: { lt: cutoff } }, take: 500, select: { id: true, riskScore: true } });
    for (const v of stale) {
      await prisma.vote.update({ where: { id: v.id }, data: { status: v.riskScore >= REVIEW_THRESHOLD ? "UNDER_REVIEW" : "AUTO_VERIFIED" } });
    }
    if (stale.length) console.log(`promoted ${stale.length} stale RECEIVED votes`);
  } catch (e) {
    console.error("sweep failed:", (e as Error).message);
  }
}

statsTick();
setInterval(statsTick, 10_000);
setInterval(sweepStaleReceived, 60_000);
process.on("SIGTERM", async () => { await prisma.$disconnect(); process.exit(0); });
