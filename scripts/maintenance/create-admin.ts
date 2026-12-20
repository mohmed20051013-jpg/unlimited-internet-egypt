/**
 * Usage: npm run admin:create -- admin@example.com SUPER_ADMIN
 * Reads the password from env ADMIN_PASSWORD (never from argv, to keep it out of shell history/process list).
 * Prints the TOTP secret + otpauth URI ONCE: scan it into an authenticator app.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword, passwordPolicyError } from "../../src/lib/security/password";
import { encryptSecret, generateTotpSecret, otpauthUri } from "../../src/lib/security/totp";

const ROLES = ["SUPER_ADMIN", "SECURITY_ADMIN", "MODERATOR", "ANALYTICS_VIEWER"];

async function main() {
  const [email, role = "MODERATOR"] = process.argv.slice(2);
  const password = process.env.ADMIN_PASSWORD ?? "";
  const key = process.env.ADMIN_TOTP_ENC_KEY ?? "";
  if (!email || !ROLES.includes(role)) throw new Error(`usage: ADMIN_PASSWORD=... npm run admin:create -- <email> <${ROLES.join("|")}>`);
  const pwErr = passwordPolicyError(password);
  if (pwErr) throw new Error(pwErr);
  if (!/^[0-9a-f]{64}$/i.test(key)) throw new Error("ADMIN_TOTP_ENC_KEY must be 64 hex chars");

  const prisma = new PrismaClient();
  try {
    const r = await prisma.adminRole.findUnique({ where: { key: role } });
    if (!r) throw new Error("roles missing: run `npm run db:seed` first");
    const secret = generateTotpSecret();
    await prisma.adminUser.create({ data: { email: email.toLowerCase(), passwordHash: await hashPassword(password), totpSecretEnc: encryptSecret(key, secret), roleId: r.id } });
    console.log(`created ${email} (${role})\nTOTP secret: ${secret}\n${otpauthUri(secret, email)}\n(shown once — store it in the authenticator now)`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
