/**
 * Usage:
 *   npm run maintenance -- purge            # retention: old security events, expired sessions/challenges
 *   npm run maintenance -- delete <token>   # data-subject deletion by card token (serial is NOT reused)
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function purge() {
  const days = Number(process.env.SECURITY_EVENT_RETENTION_DAYS || 90);
  const cutoff = new Date(Date.now() - days * 86400_000);
  const [ev, ses, tok] = await Promise.all([
    prisma.securityEvent.deleteMany({ where: { createdAt: { lt: cutoff } } }),
    prisma.adminSession.deleteMany({ where: { absoluteExpiresAt: { lt: new Date() } } }),
    prisma.verificationToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 86400_000) } } })
  ]);
  console.log(`purged: security_events=${ev.count} (older than ${days}d), admin_sessions=${ses.count}, verification_tokens=${tok.count}`);
}

async function del(token?: string) {
  if (!token || !/^[A-Za-z0-9_-]{32}$/.test(token)) throw new Error("valid 32-char card token required");
  const card = await prisma.publicCard.findUnique({ where: { publicToken: token } });
  if (!card) throw new Error("not found");
  await prisma.vote.delete({ where: { id: card.voteId } }); // cascades card, verifications, tokens
  console.log("deleted participation (sequence number stays reserved)");
}

(async () => {
  const [cmd, arg] = process.argv.slice(2);
  if (cmd === "purge") await purge();
  else if (cmd === "delete") await del(arg);
  else throw new Error("unknown command");
})().catch((e) => { console.error(e.message); process.exit(1); }).finally(() => prisma.$disconnect());
