import type { RenewalKey, StanceKey } from "../constants.ts";

export type CubeRow = {
  governorate: string;
  category: string;
  renewals: RenewalKey;
  stance: StanceKey;
  count: number;
};

/**
 * How many participants selected each problem, per governorate scope ("all" = every governorate).
 * A participant who picked three problems is counted once in each of the three, so the shares can
 * add up to more than 100% — that is the correct reading of a multi-select question.
 */
export type ProblemCount = { scope: string; problem: string; count: number };

export type StatusCounts = {
  RECEIVED: number;
  AUTO_VERIFIED: number;
  VERIFIED: number;
  UNDER_REVIEW?: number;
  REJECTED?: number;
};

export type Slice = { key: string; count: number; pct: number | null };

export type StatsPayload = {
  updatedAt: string;
  scope: "all" | string;
  /**
   * Every total is named for exactly what it counts:
   *  - all: every stored row, including ones excluded from the published numbers
   *  - counted: rows that appear in the published statistics
   *  - autoVerified / verified: the two levels inside "counted"
   *  - received: rows still waiting for the automated decision (normally transient)
   */
  totals: {
    all: number;
    counted: number;
    received: number;
    autoVerified: number;
    verified: number;
    underReview: number;
    rejected: number;
    /** Counted rows whose participant signed in with Telegram. */
    telegramVerified: number;
    /** Counted rows with no Telegram account attached. */
    telegramUnverified: number;
  };
  kpis: {
    avgRenewals: number | null;
    /** "5 or more" is counted as 5, so the real average is >= this value */
    avgRenewalsIsLowerBound: boolean;
    exhaustedEarlyPct: number | null;
    supportPct: number | null;
  };
  byCategory: Slice[];
  /** Each problem's share of the participants (not of the answers): the sum can exceed 100%. */
  byProblem: Slice[];
  /** True when the problem question allows more than one answer, so the UI explains the shares. */
  problemsMultiSelect: boolean;
  byGovernorate: Slice[];
  byRenewals: Slice[];
  byStance: Slice[];
  /** Size of the sample every percentage is computed from. Shown next to the percentages. */
  sampleSize: number;
  /** true when the sample is too small to read percentages as a trend */
  smallSample: boolean;
};

export const SMALL_SAMPLE_BELOW = 100;
const RENEWAL_NUM: Record<RenewalKey, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE_PLUS: 5 };

export function pct(n: number, d: number): number | null {
  if (d <= 0) return null;
  return Math.round((n / d) * 1000) / 10;
}

function tally<T extends string>(rows: CubeRow[], pick: (r: CubeRow) => T, keys: readonly string[], total: number): Slice[] {
  const m = new Map<string, number>(keys.map((k) => [k, 0]));
  for (const r of rows) m.set(pick(r), (m.get(pick(r)) ?? 0) + r.count);
  return [...m.entries()].map(([key, count]) => ({ key, count, pct: pct(count, total) }));
}

export type KeyUniverse = {
  governorates: readonly string[];
  categories: readonly string[];
  problems: readonly string[];
  renewals: readonly string[];
  stances: readonly string[];
};

/**
 * Pure function: every number is derived from DB-grouped counts. Nothing is invented.
 * `cube` contains ONLY rows of counted statuses; `statuses` is the per-status breakdown.
 */
export function buildStats(
  cube: CubeRow[],
  statuses: StatusCounts,
  universe: KeyUniverse,
  now: Date,
  governorate?: string,
  telegram: { verified: number; unverified: number } = { verified: 0, unverified: 0 },
  problemCounts: ProblemCount[] = []
): StatsPayload {
  const rows = governorate ? cube.filter((r) => r.governorate === governorate) : cube;
  const total = rows.reduce((s, r) => s + r.count, 0);

  let renewalSum = 0;
  let support = 0;
  for (const r of rows) {
    renewalSum += RENEWAL_NUM[r.renewals] * r.count;
    if (r.stance === "SUPPORT") support += r.count;
  }

  // Problems are counted per participant, so they come from their own query rather than the cube.
  const scopeKey = governorate ?? "all";
  const problemMap = new Map<string, number>(universe.problems.map((k) => [k, 0]));
  for (const pc of problemCounts) {
    // Rows arrive per governorate; the national view adds every governorate together.
    if (scopeKey !== "all" && pc.scope !== scopeKey) continue;
    problemMap.set(pc.problem, (problemMap.get(pc.problem) ?? 0) + pc.count);
  }
  const exhausted = problemMap.get("QUOTA_EXHAUSTED_EARLY") ?? 0;

  const underReview = statuses.UNDER_REVIEW ?? 0;
  const rejected = statuses.REJECTED ?? 0;
  const all = statuses.RECEIVED + statuses.AUTO_VERIFIED + statuses.VERIFIED + underReview + rejected;

  const totals = governorate
    ? { all: total, counted: total, received: 0, autoVerified: 0, verified: 0, underReview: 0, rejected: 0, telegramVerified: 0, telegramUnverified: 0 }
    : {
        all,
        counted: total,
        received: statuses.RECEIVED,
        autoVerified: statuses.AUTO_VERIFIED,
        verified: statuses.VERIFIED,
        underReview,
        rejected,
        telegramVerified: telegram.verified,
        telegramUnverified: telegram.unverified
      };

  return {
    updatedAt: now.toISOString(),
    scope: governorate ?? "all",
    totals,
    kpis: {
      avgRenewals: total > 0 ? Math.round((renewalSum / total) * 100) / 100 : null,
      avgRenewalsIsLowerBound: rows.some((r) => r.renewals === "FIVE_PLUS"),
      exhaustedEarlyPct: pct(exhausted, total),
      supportPct: pct(support, total)
    },
    byCategory: tally(rows, (r) => r.category, universe.categories, total),
    byProblem: [...problemMap.entries()].map(([key, count]) => ({ key, count, pct: pct(count, total) })),
    problemsMultiSelect: true,
    byGovernorate: tally(cube, (r) => r.governorate, universe.governorates, cube.reduce((s, r) => s + r.count, 0)),
    byRenewals: tally(rows, (r) => r.renewals, universe.renewals, total),
    byStance: tally(rows, (r) => r.stance, universe.stances, total),
    sampleSize: total,
    smallSample: total < SMALL_SAMPLE_BELOW
  };
}
