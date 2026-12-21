/** Requires a migrated + seeded PostgreSQL (see CI). Run: npm run test:integration */
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { createVote } from "../../src/lib/services/vote";
import { computeCubeFromDb } from "../../src/lib/services/stats";
import { buildStats } from "../../src/lib/analytics/compute";
import { randomToken } from "../../src/lib/security/tokens";
import { CATEGORIES, GOVERNORATES, PROBLEM_KEYS, RENEWAL_KEYS, STANCE_KEYS } from "../../src/lib/constants";
import { randomUUID } from "node:crypto";

const prisma = new PrismaClient();
const flags = { votingOpen: true, maintenance: false, quarantine: false };
const input: Parameters<typeof createVote>[0] = { governorate: "cairo", category: "remote-dev", problems: ["QUOTA_EXHAUSTED_EARLY"], renewals: "THREE", stance: "SUPPORT", consentProcessing: true, showNameInGallery: false, turnstileToken: "x".repeat(20) };
const ctx = (pid = randomToken(32), key = randomUUID(), fillMs: number | null = 20_000) => ({ participantToken: pid, fillMs, idempotencyKey: key, flags });

before(async () => { await prisma.$executeRaw`TRUNCATE votes, anonymous_participants CASCADE`; });
after(async () => { await prisma.$disconnect(); });

test("a valid vote is stored, gets a unique DB serial and a 32-char public token", async () => {
  const a = await createVote({ ...input }, ctx());
  const b = await createVote({ ...input }, ctx());
  assert.equal(a.kind, "created"); assert.equal(b.kind, "created");
  if (a.kind !== "created" || b.kind !== "created") return;
  assert.notEqual(a.serial, b.serial);
  assert.equal(a.token.length, 32);
  assert.equal(a.status, "AUTO_VERIFIED");
});

test("same participant cannot vote twice (duplicate returns the original card)", async () => {
  const pid = randomToken(32);
  const first = await createVote({ ...input }, ctx(pid));
  const second = await createVote({ ...input, stance: "OPPOSE" }, ctx(pid));
  assert.equal(second.kind, "duplicate");
  if (first.kind === "created" && second.kind === "duplicate") assert.equal(second.token, first.token);
});

test("replayed idempotency key returns the same result without a new row", async () => {
  const key = randomUUID();
  const before = await prisma.vote.count();
  const a = await createVote({ ...input }, ctx(randomToken(32), key));
  const b = await createVote({ ...input }, ctx(randomToken(32), key));
  assert.equal(a.kind, "created"); assert.equal(b.kind, "replayed");
  assert.equal(await prisma.vote.count(), before + 1);
});

test("concurrent submissions from one participant create exactly one active vote", async () => {
  const pid = randomToken(32);
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => createVote({ ...input }, ctx(pid))));
  const created = results.filter((r) => r.status === "fulfilled" && r.value.kind === "created").length;
  assert.equal(created, 1);
  const hash = await prisma.anonymousParticipant.findMany({ include: { votes: true } });
  assert.ok(hash.every((p) => p.votes.filter((v) => v.status !== "REJECTED").length <= 1));
});

test("suspicious submissions (too fast / quarantine) go UNDER_REVIEW and are excluded from stats", async () => {
  const fast = await createVote({ ...input }, ctx(randomToken(32), randomUUID(), 300));
  assert.equal(fast.kind === "created" && fast.status, "UNDER_REVIEW");
  const q = await createVote({ ...input }, { ...ctx(), flags: { ...flags, quarantine: true } });
  assert.equal(q.kind === "created" && q.status, "UNDER_REVIEW");
  const { cube, statuses } = await computeCubeFromDb();
  const counted = cube.reduce((s, r) => s + r.count, 0);
  assert.equal(counted, statuses.RECEIVED + statuses.AUTO_VERIFIED + statuses.VERIFIED);
  assert.ok((statuses.UNDER_REVIEW ?? 0) >= 2);
});

test("statistics are exactly derived from rows", async () => {
  const { cube, statuses, at } = await computeCubeFromDb();
  const u = { governorates: GOVERNORATES.map((g) => g.slug), categories: CATEGORIES.map((c) => c.slug), problems: PROBLEM_KEYS, renewals: RENEWAL_KEYS, stances: STANCE_KEYS };
  const s = buildStats(cube, statuses, u, new Date(at));
  const dbCount = await prisma.vote.count({ where: { status: { in: ["RECEIVED", "AUTO_VERIFIED", "VERIFIED"] } } });
  assert.equal(s.totals.counted, dbCount);
  assert.equal(s.byGovernorate.reduce((a, x) => a + x.count, 0), dbCount);
});

test("DB trigger: answers and serial are immutable, status is not", async () => {
  const v = await prisma.vote.findFirstOrThrow();
  await assert.rejects(prisma.vote.update({ where: { id: v.id }, data: { stance: v.stance === "SUPPORT" ? "OPPOSE" : "SUPPORT" } }));
  await assert.rejects(prisma.$executeRaw`UPDATE votes SET serial = serial + 100000 WHERE id = ${v.id}::uuid`);
  await prisma.vote.update({ where: { id: v.id }, data: { status: "UNDER_REVIEW" } });
});

test("DB trigger: audit_logs is append-only", async () => {
  const row = await prisma.auditLog.create({ data: { action: "test" } });
  await assert.rejects(prisma.auditLog.update({ where: { id: row.id }, data: { action: "tampered" } }));
  await assert.rejects(prisma.auditLog.delete({ where: { id: row.id } }));
});

test("serial is never reused after deletion", async () => {
  const a = await createVote({ ...input }, ctx());
  assert.equal(a.kind, "created");
  if (a.kind !== "created") return;
  const card = await prisma.publicCard.findUniqueOrThrow({ where: { publicToken: a.token } });
  await prisma.vote.delete({ where: { id: card.voteId } });
  const b = await createVote({ ...input }, ctx());
  assert.ok(b.kind === "created" && b.serial > a.serial);
});

test("invalid governorate reference is rejected without writing", async () => {
  const n = await prisma.vote.count();
  const r = await createVote({ ...input, governorate: "atlantis" as never }, ctx());
  assert.equal(r.kind, "invalid_reference");
  assert.equal(await prisma.vote.count(), n);
});

test("one participation per Telegram account, even from a different browser", async () => {
  const first = await createVote({ ...input }, { ...ctx(), telegramId: "777000111" });
  const second = await createVote({ ...input }, { ...ctx(), telegramId: "777000111" });
  assert.equal(first.kind, "created");
  assert.equal(second.kind, "duplicate");
  if (first.kind === "created" && second.kind === "duplicate") assert.equal(second.token, first.token);
  const rows = await prisma.vote.count({ where: { telegramId: "777000111" } });
  assert.equal(rows, 1);
});
