import { prisma } from "../db/prisma";
import { env } from "../env";
import { hashPassword } from "../security/password";
import { randomToken } from "../security/tokens";
import { encryptSecret, generateTotpSecret } from "../security/totp";
import { audit, createAdminSession } from "./admin-session";

/**
 * Owner access through Telegram Login.
 *
 * The dashboard is email + password + TOTP. The owner asked to get in with the same Telegram
 * account he uses as a visitor, so a Telegram id listed in ADMIN_TELEGRAM_IDS is mapped to a real
 * AdminUser row (deterministic email, random password and random TOTP secret that nobody holds).
 * That row can read and review, but every SENSITIVE_ACTIONS call still asks for a fresh TOTP code,
 * so a Telegram login can never toggle the emergency switch, manage admins, export data or change
 * settings. Removing the id from the env var closes the door immediately.
 */
export function adminTelegramIds(): string[] {
  return (env().ADMIN_TELEGRAM_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function grantTelegramAdmin(telegramId: string, ipHashValue: string): Promise<{ token: string; maxAgeSec: number } | null> {
  const id = String(telegramId);
  if (!adminTelegramIds().includes(id)) return null;
  const email = `tg-${id}@admin.netbilahdoud.us.ci`;
  let admin = await prisma.adminUser.findUnique({ where: { email } });
  if (!admin) {
    const role = await prisma.adminRole.findUnique({ where: { key: "SUPER_ADMIN" } });
    if (!role) return null;
    admin = await prisma.adminUser.create({
      data: {
        email,
        passwordHash: await hashPassword(randomToken(32)),
        totpSecretEnc: encryptSecret(env().ADMIN_TOTP_ENC_KEY, generateTotpSecret()),
        roleId: role.id
      }
    });
    await audit(admin.id, "admin_created_via_telegram", { type: "admin", id: admin.id }, { telegramId: id }, ipHashValue);
  }
  if (!admin.active) return null;
  const session = await createAdminSession(admin.id, ipHashValue, new Date());
  await audit(admin.id, "login_telegram", { type: "admin", id: admin.id }, { telegramId: id }, ipHashValue);
  return session;
}
