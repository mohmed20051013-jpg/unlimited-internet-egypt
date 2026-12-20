import { prisma } from "../db/prisma";
import { cacheGet, cacheSet } from "../cache/redis";
import { buildStats, type CubeRow, type StatsPayload, type StatusCounts } from "../analytics/compute";
import { CATEGORIES, COUNTED_STATUSES, GOVERNORATES, PROBLEM_KEYS, RENEWAL_KEYS, STANCE_KEYS } from "../constants";

const universe = {
  governorates: GOVERNORATES.map((g) => g.slug),
  categories: CATEGORIES.map((c) => c.slug),
  problems: PROBLEM_KEYS,
  renewals: RENEWAL_KEYS,
  stances: STANCE_KEYS
};

export const STATS_TTL_SEC = 10;
type Cube = { cube: CubeRow[]; statuses: StatusCounts; telegram: { verified: number; unverified: number }; at: string };

/** The only place that reads votes for statistics: 4 grouped queries, independent of traffic. */
export async function computeCubeFromDb(): Promise<Cube> {
  const [rows, statusRows, govs, cats, tgVerified, tgUnverified] = await Promise.all([
    prisma.vote.groupBy({
      by: ["governorateId", "categoryId", "problem", "renewals", "stance"],
      where: { status: { in: COUNTED_STATUSES } },
      _count: { _all: true }
    }),
    prisma.vote.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.governorate.findMany({ select: { id: true, slug: true } }),
    prisma.category.findMany({ select: { id: true, slug: true } }),
    prisma.vote.count({ where: { status: { in: COUNTED_STATUSES }, telegramId: { not: null } } }),
    prisma.vote.count({ where: { status: { in: COUNTED_STATUSES }, telegramId: null } })
  ]);
  const gSlug = new Map(govs.map((g) => [g.id, g.slug]));
  const cSlug = new Map(cats.map((c) => [c.id, c.slug]));
  const cube: CubeRow[] = rows.map((r) => ({
    governorate: gSlug.get(r.governorateId) ?? "unknown",
    category: cSlug.get(r.categoryId) ?? "unknown",
    problem: r.problem,
    renewals: r.renewals,
    stance: r.stance,
    count: r._count._all
  }));
  const statuses: StatusCounts = { RECEIVED: 0, AUTO_VERIFIED: 0, VERIFIED: 0, UNDER_REVIEW: 0, REJECTED: 0 };
  for (const s of statusRows) statuses[s.status] = s._count._all;
  return { cube, statuses, telegram: { verified: tgVerified, unverified: tgUnverified }, at: new Date().toISOString() };
}

/** Called by workers/analytics every 10 s: refresh cube, persist snapshot, warm cache. */
export async function refreshStatsSnapshot(): Promise<StatsPayload> {
  const c = await computeCubeFromDb();
  await prisma.aggregatedStatistic.upsert({
    where: { key: "cube" },
    create: { key: "cube", payload: c as never },
    update: { payload: c as never, computedAt: new Date() }
  });
  await cacheSet("uim:cube2", c, 60);
  const payload = buildStats(c.cube, c.statuses, universe, new Date(c.at), undefined, c.telegram);
  await cacheSet("uim:stats:all", payload, 60);
  return payload;
}

async function getCube(): Promise<Cube> {
  const cached = await cacheGet<Cube>("uim:cube2");
  if (cached) return cached;
  const row = await prisma.aggregatedStatistic.findUnique({ where: { key: "cube" } });
  if (row && Date.now() - row.computedAt.getTime() < 120_000) {
    const c = row.payload as unknown as Cube;
    await cacheSet("uim:cube2", c, STATS_TTL_SEC);
    return c;
  }
  const c = await computeCubeFromDb(); // fallback when no worker is running
  await cacheSet("uim:cube2", c, STATS_TTL_SEC);
  return c;
}

/** Public stats. The visitor path never queries votes directly: Redis → snapshot row → (fallback) grouped query. */
export async function getStats(scope: string = "all"): Promise<StatsPayload> {
  const key = `uim:stats:${scope}`;
  const hit = await cacheGet<StatsPayload>(key);
  if (hit) return hit;
  const c = await getCube();
  const gov = scope === "all" ? undefined : scope;
  const payload = buildStats(c.cube, c.statuses, universe, new Date(c.at), gov, c.telegram);
  await cacheSet(key, payload, STATS_TTL_SEC);
  return payload;
}

export const isGovernorateSlug = (s: string) => GOVERNORATES.some((g) => g.slug === s);

export type Growth = { last24h: number; previous24h: number; changePct: number | null };

/** "Participation growth" indicator: counted participations in the last 24 h vs the 24 h before. Cached 60 s. */
export async function getGrowth(): Promise<Growth> {
  const hit = await cacheGet<Growth>("uim:growth");
  if (hit) return hit;
  const now = Date.now();
  const d24 = new Date(now - 24 * 3600_000);
  const d48 = new Date(now - 48 * 3600_000);
  const [last24h, previous24h] = await Promise.all([
    prisma.vote.count({ where: { status: { in: COUNTED_STATUSES }, createdAt: { gte: d24 } } }),
    prisma.vote.count({ where: { status: { in: COUNTED_STATUSES }, createdAt: { gte: d48, lt: d24 } } })
  ]);
  const g: Growth = { last24h, previous24h, changePct: previous24h > 0 ? Math.round(((last24h - previous24h) / previous24h) * 1000) / 10 : null };
  await cacheSet("uim:growth", g, 60);
  return g;
}

export type Activity = {
  last24h: number;
  last7d: number;
  last30d: number;
  /** Counted participations per day for the last 14 days, oldest first. */
  daily: { day: string; count: number }[];
  /** Distinct pseudonymous browser ids. This counts devices, not people, and is labelled that way. */
  distinctDevices: number;
};

/** Admin overview only (low traffic, never used by the public page). */
export async function getActivity(): Promise<Activity> {
  const now = Date.now();
  const d1 = new Date(now - 24 * 3600_000);
  const d7 = new Date(now - 7 * 24 * 3600_000);
  const d30 = new Date(now - 30 * 24 * 3600_000);
  const [last24h, last7d, last30d, distinctDevices] = await Promise.all([
    prisma.vote.count({ where: { status: { in: COUNTED_STATUSES }, createdAt: { gte: d1 } } }),
    prisma.vote.count({ where: { status: { in: COUNTED_STATUSES }, createdAt: { gte: d7 } } }),
    prisma.vote.count({ where: { status: { in: COUNTED_STATUSES }, createdAt: { gte: d30 } } }),
    prisma.anonymousParticipant.count({ where: { votes: { some: { status: { in: COUNTED_STATUSES } } } } })
  ]);
  const rows = await prisma.$queryRaw<{ day: Date; count: bigint }[]>`
    SELECT date_trunc('day', created_at) AS day, count(*) AS count
    FROM votes
    WHERE created_at >= ${d30} AND status IN ('RECEIVED','AUTO_VERIFIED','VERIFIED')
    GROUP BY 1 ORDER BY 1
  `;
  const byDay = new Map(rows.map((r) => [r.day.toISOString().slice(0, 10), Number(r.count)]));
  const daily: { day: string; count: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now - i * 24 * 3600_000).toISOString().slice(0, 10);
    daily.push({ day: d, count: byDay.get(d) ?? 0 });
  }
  return { last24h, last7d, last30d, daily, distinctDevices };
}
