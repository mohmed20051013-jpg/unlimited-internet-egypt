import { cacheGet, cacheSet } from "./redis";
import { prisma } from "../db/prisma";

export type Flags = {
  /** false → no new participations accepted */
  votingOpen: boolean;
  /** true → public site shows the maintenance page */
  maintenance: boolean;
  /** true → every new participation is quarantined (UNDER_REVIEW, excluded from stats) */
  quarantine: boolean;
};

export const DEFAULT_FLAGS: Flags = { votingOpen: true, maintenance: false, quarantine: false };
export const FLAGS_CACHE_KEY = "uim:flags";

export async function getFlags(): Promise<Flags> {
  const cached = await cacheGet<Flags>(FLAGS_CACHE_KEY);
  if (cached) return { ...DEFAULT_FLAGS, ...cached };
  try {
    const row = await prisma.systemSetting.findUnique({ where: { key: "flags" } });
    const flags = { ...DEFAULT_FLAGS, ...((row?.value as Partial<Flags>) ?? {}) };
    await cacheSet(FLAGS_CACHE_KEY, flags, 30);
    return flags;
  } catch (err) {
    console.error("[flags] db read failed, using defaults", (err as Error).message);
    return DEFAULT_FLAGS;
  }
}

/** DB is the source of truth; Redis mirror (no TTL-based staleness for the edge middleware) is refreshed immediately. */
export async function setFlags(patch: Partial<Flags>, adminId: string): Promise<Flags> {
  const current = await getFlags();
  const next = { ...current, ...patch };
  await prisma.systemSetting.upsert({
    where: { key: "flags" },
    create: { key: "flags", value: next, updatedById: adminId },
    update: { value: next, updatedById: adminId }
  });
  await cacheSet(FLAGS_CACHE_KEY, next, 24 * 3600);
  return next;
}
