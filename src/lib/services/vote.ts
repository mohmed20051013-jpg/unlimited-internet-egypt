import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma";
import { env } from "../env";
import { CONSENT_VERSION } from "../constants";
import { evaluateRisk } from "../security/risk";
import { hmacHex, randomToken } from "../security/tokens";
import type { VoteInput } from "../validation/vote";
import type { Flags } from "../cache/flags";

export type VoteOutcome =
  | { kind: "created" | "replayed" | "duplicate"; token: string; serial: number; status: string }
  | { kind: "invalid_reference" }
  | { kind: "phone_used" };

type Ctx = {
  participantToken: string;
  fillMs: number | null;
  idempotencyKey: string;
  flags: Flags;
  /** Telegram user id, already verified and bound by the route. */
  telegramId?: string | null;
  /** HMAC of a proven +20 number. Only set when the visitor came from outside Egypt. */
  phoneHash?: string | null;
};

type ExistingCard = { token: string; serial: number; status: string };

async function existingByIdempotency(key: string): Promise<ExistingCard | null> {
  const v = await prisma.vote.findUnique({ where: { idempotencyKey: key }, include: { card: true } });
  return v?.card ? { token: v.card.publicToken, serial: v.serial, status: v.status } : null;
}

async function existingByTelegram(telegramId: string): Promise<ExistingCard | null> {
  const v = await prisma.vote.findUnique({ where: { telegramId }, include: { card: true } });
  return v?.card ? { token: v.card.publicToken, serial: v.serial, status: v.status } : null;
}

async function existingByParticipant(participantId: string): Promise<ExistingCard | null> {
  const v = await prisma.vote.findFirst({ where: { participantId, status: { not: "REJECTED" } }, include: { card: true } });
  return v?.card ? { token: v.card.publicToken, serial: v.serial, status: v.status } : null;
}

/**
 * Hot path. Deliberately light: 1 lookup + 1 transaction + 1 update. No aggregation here (stats are computed by the worker/cache).
 * Anti-duplicate: HMAC(device token) → AnonymousParticipant (unique) + partial unique index on votes(participant_id) WHERE status<>'REJECTED'.
 */
export async function createVote(input: VoteInput, ctx: Ctx): Promise<VoteOutcome> {
  const replay = await existingByIdempotency(ctx.idempotencyKey);
  if (replay) return { kind: "replayed", ...replay };

  // One participation per Telegram account, independent of the browser cookie.
  if (ctx.telegramId) {
    const viaTelegram = await existingByTelegram(ctx.telegramId);
    if (viaTelegram) return { kind: "duplicate", ...viaTelegram };
  }

  const dedupeHash = hmacHex(env().DEDUPE_HMAC_SECRET, ctx.participantToken);
  const risk = evaluateRisk({
    honeypotFilled: !!input.website && input.website.trim() !== "",
    fillMs: ctx.fillMs,
    displayName: input.displayName,
    quarantineMode: ctx.flags.quarantine
  });
  const name = input.displayName?.trim() || null;

  // Everything that can be done outside a write transaction is done outside it: holding a
  // transaction open while another request waits on the same participant row is what made
  // concurrent double-submits fail with "Unable to start a transaction in the given time".
  const [gov, cat] = await Promise.all([
    prisma.governorate.findUnique({ where: { slug: input.governorate } }),
    prisma.category.findUnique({ where: { slug: input.category } })
  ]);
  if (!gov?.active || !cat?.active) return { kind: "invalid_reference" };

  // Single statement (INSERT ... ON CONFLICT): no long lock on the participant row.
  const participant = await prisma.anonymousParticipant.upsert({ where: { dedupeHash }, create: { dedupeHash }, update: {} });
  const already = await existingByParticipant(participant.id);
  if (already) return { kind: "duplicate", ...already };

  try {
    const vote = await prisma.vote.create({
      data: {
        participantId: participant.id,
        governorateId: gov.id,
        categoryId: cat.id,
        problems: input.problems,
        renewals: input.renewals,
        stance: input.stance,
        displayName: name,
        showNameInGallery: name ? input.showNameInGallery : false,
        consentVersion: CONSENT_VERSION,
        status: "RECEIVED",
        riskScore: risk.score,
        riskFlags: risk.flags,
        idempotencyKey: ctx.idempotencyKey,
        telegramId: ctx.telegramId ?? null,
        phoneVerified: !!ctx.phoneHash,
        card: { create: { publicToken: randomToken(24) } },
        verifications: {
          create: [
            { method: "TURNSTILE", result: "PASSED" },
            ...(ctx.phoneHash ? [{ method: "TELEGRAM_CONTACT" as const, result: "PASSED" as const, phoneHash: ctx.phoneHash }] : [])
          ]
        }
      },
      include: { card: true }
    });

    // Stage 2: automated decision. If the process dies before this line, workers/analytics sweeps stale RECEIVED rows.
    const final = await prisma.vote.update({ where: { id: vote.id }, data: { status: risk.status } });
    return { kind: "created", token: vote.card!.publicToken, serial: final.serial, status: final.status };
  } catch (err) {
    // Unique violation (same participant, same idempotency key, or same phone) or a write
    // conflict/timeout: re-read and hand back the card that already exists instead of a 500.
    // A P2002 on the phone index means the number already verified another participation.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002" && ctx.phoneHash) {
      const target = String((err.meta as { target?: unknown })?.target ?? "");
      if (target.includes("phone_hash") || target.includes("vote_verifications")) return { kind: "phone_used" };
    }
    const retryable = err instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2028", "P2034"].includes(err.code);
    if (retryable) {
      const again =
        (await existingByIdempotency(ctx.idempotencyKey)) ??
        (ctx.telegramId ? await existingByTelegram(ctx.telegramId) : null) ??
        (await existingByParticipant(participant.id));
      if (again) return { kind: "duplicate", ...again };
    }
    throw err;
  }
}


export type ExistingVoteForVisitor = {
  cardToken: string;
  serial: number;
  /** Every problem this participant selected. */
  problems: string[];
  governorateAr: string;
  stance: string;
  createdAt: Date;
};

/**
 * The visitor's own participation, looked up on the server. The browser cookie only identifies the
 * device; a Telegram-bound visitor is matched by account, so clearing cookies does not make the
 * site pretend they have not voted.
 */
export async function findVoteForVisitor(input: { participantToken?: string | null; telegramId?: string | null }): Promise<ExistingVoteForVisitor | null> {
  const select = {
    serial: true,
    problems: true,
    stance: true,
    createdAt: true,
    governorate: { select: { nameAr: true } },
    card: { select: { publicToken: true } }
  } as const;
  try {
    if (input.telegramId) {
      const byTg = await prisma.vote.findUnique({ where: { telegramId: input.telegramId }, select });
      if (byTg?.card) return { cardToken: byTg.card.publicToken, serial: byTg.serial, problems: byTg.problems, governorateAr: byTg.governorate.nameAr, stance: byTg.stance, createdAt: byTg.createdAt };
    }
    if (input.participantToken) {
      const dedupeHash = hmacHex(env().DEDUPE_HMAC_SECRET, input.participantToken);
      const participant = await prisma.anonymousParticipant.findUnique({ where: { dedupeHash }, select: { id: true } });
      if (participant) {
        const byDevice = await prisma.vote.findFirst({ where: { participantId: participant.id }, select });
        if (byDevice?.card) return { cardToken: byDevice.card.publicToken, serial: byDevice.serial, problems: byDevice.problems, governorateAr: byDevice.governorate.nameAr, stance: byDevice.stance, createdAt: byDevice.createdAt };
      }
    }
  } catch (err) {
    console.error("[vote] visitor lookup failed", (err as Error).message);
  }
  return null;
}
