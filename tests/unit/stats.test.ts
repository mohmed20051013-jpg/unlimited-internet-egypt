import test from "node:test";
import assert from "node:assert/strict";
import { buildStats, pct, type CubeRow, type ProblemCount } from "../../src/lib/analytics/compute.ts";
import { GOVERNORATES, CATEGORIES, PROBLEM_KEYS, RENEWAL_KEYS, STANCE_KEYS } from "../../src/lib/constants.ts";

const universe = {
  governorates: GOVERNORATES.map((g) => g.slug),
  categories: CATEGORIES.map((c) => c.slug),
  problems: PROBLEM_KEYS,
  renewals: RENEWAL_KEYS,
  stances: STANCE_KEYS
};
const NOW = new Date("2026-12-20T10:00:00Z");

test("27 unique governorates", () => {
  assert.equal(GOVERNORATES.length, 27);
  assert.equal(new Set(GOVERNORATES.map((g) => g.slug)).size, 27);
  assert.equal(new Set(GOVERNORATES.map((g) => g.nameAr)).size, 27);
});

test("excluded statuses are reported but never counted", () => {
  const s = buildStats(cube, { RECEIVED: 1, AUTO_VERIFIED: 8, VERIFIED: 1, UNDER_REVIEW: 3, REJECTED: 2 }, universe, NOW);
  assert.equal(s.totals.counted, 10);
  assert.equal(s.totals.all, 15);
  assert.equal(s.totals.underReview, 3);
  assert.equal(s.totals.rejected, 2);
  assert.equal(s.sampleSize, 10);
});

test("empty database yields zeros and nulls (no invented numbers)", () => {
  const s = buildStats([], { RECEIVED: 0, AUTO_VERIFIED: 0, VERIFIED: 0 }, universe, NOW);
  assert.equal(s.totals.counted, 0);
  assert.equal(s.kpis.avgRenewals, null);
  assert.equal(s.kpis.supportPct, null);
  assert.equal(s.byGovernorate.length, 27);
  assert.ok(s.byGovernorate.every((g) => g.count === 0 && g.pct === null));
  assert.equal(s.smallSample, true);
});

const cube: CubeRow[] = [
  { governorate: "cairo", category: "remote-dev", renewals: "THREE", stance: "SUPPORT", count: 6 },
  { governorate: "cairo", category: "student-researcher", renewals: "TWO", stance: "SUPPORT", count: 2 },
  { governorate: "giza", category: "household", renewals: "FIVE_PLUS", stance: "UNSURE", count: 1 },
  { governorate: "dakahlia", category: "household", renewals: "ONE", stance: "OPPOSE", count: 1 }
];

/** Multi-select: the same participant can appear under several problems. */
const problemCounts: ProblemCount[] = [
  { scope: "cairo", problem: "QUOTA_EXHAUSTED_EARLY", count: 6 },
  { scope: "cairo", problem: "EXTRA_PACKAGE_COST", count: 2 },
  { scope: "dakahlia", problem: "EXTRA_PACKAGE_COST", count: 1 },
  { scope: "giza", problem: "UNFAIR_PRICING", count: 1 },
  { scope: "dakahlia", problem: "OTHER", count: 1 }
];

test("KPIs are exact functions of the counts", () => {
  const s = buildStats(cube, { RECEIVED: 1, AUTO_VERIFIED: 8, VERIFIED: 1 }, universe, NOW, undefined, undefined, problemCounts);
  assert.equal(s.totals.counted, 10);
  assert.equal(s.totals.received + s.totals.autoVerified + s.totals.verified, 10);
  // "all" also carries the excluded rows, so the two numbers can never be confused again.
  assert.equal(s.totals.all, 10);
  assert.equal(s.totals.underReview, 0);
  assert.equal(s.totals.rejected, 0);
  assert.equal(s.sampleSize, 10);
  // (6*3 + 2*2 + 1*5 + 1*1) / 10 = 2.8
  assert.equal(s.kpis.avgRenewals, 2.8);
  assert.equal(s.kpis.avgRenewalsIsLowerBound, true);
  assert.equal(s.kpis.exhaustedEarlyPct, 60);
  assert.equal(s.kpis.supportPct, 80);
  assert.equal(s.byStance.find((x) => x.key === "UNSURE")?.count, 1);
  assert.equal(s.byGovernorate.find((x) => x.key === "cairo")?.count, 8);
  assert.equal(s.byGovernorate.find((x) => x.key === "cairo")?.pct, 80);
  for (const group of [s.byCategory, s.byRenewals, s.byStance, s.byGovernorate]) {
    assert.equal(group.reduce((a, x) => a + x.count, 0), 10);
  }
  // Multi-select shares are of participants, so they can add up to more than 100%.
  assert.equal(s.byProblem.find((x) => x.key === "EXTRA_PACKAGE_COST")?.count, 3);
  assert.equal(s.byProblem.find((x) => x.key === "EXTRA_PACKAGE_COST")?.pct, 30);
  // 6 + 3 + 1 + 1 = 11 answers from 10 participants: the shares add up past 100%, by design.
  assert.equal(s.byProblem.reduce((a, x) => a + x.count, 0), 11);
  assert.equal(s.problemsMultiSelect, true);
});

test("governorate scope filters marginals but keeps the national map", () => {
  const s = buildStats(cube, { RECEIVED: 0, AUTO_VERIFIED: 10, VERIFIED: 0 }, universe, NOW, "cairo", undefined, problemCounts);
  assert.equal(s.totals.counted, 8);
  assert.equal(s.kpis.supportPct, 100);
  assert.equal(s.byGovernorate.find((x) => x.key === "giza")?.count, 1);
  assert.equal(s.byProblem.find((x) => x.key === "QUOTA_EXHAUSTED_EARLY")?.count, 6);
  assert.equal(s.byProblem.find((x) => x.key === "QUOTA_EXHAUSTED_EARLY")?.pct, 75);
  assert.equal(s.byProblem.find((x) => x.key === "OTHER")?.count, 0);
});

test("pct rounding and zero denominator", () => {
  assert.equal(pct(1, 3), 33.3);
  assert.equal(pct(1, 0), null);
});
