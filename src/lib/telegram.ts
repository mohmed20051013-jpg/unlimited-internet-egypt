import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Telegram Login verification (https://core.telegram.org/widgets/login#checking-authorization).
 *
 * The widget hands the browser a payload signed with a key derived from the bot token:
 *   secret_key = SHA256(bot_token)
 *   hash       = HMAC_SHA256(secret_key, data_check_string)
 * The signature is verified here, on the server, and the payload is never trusted as-is.
 */

export type TelegramPayload = {
  id: string;
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  auth_date: string;
  hash: string;
};

export const TELEGRAM_MAX_AGE_SEC = 24 * 60 * 60;

export type TelegramCheck = { ok: true; id: string; displayName: string } | { ok: false; reason: "missing_fields" | "bad_signature" | "expired" | "future" | "not_configured" };

export function telegramDataCheckString(payload: Record<string, string>): string {
  return Object.keys(payload)
    .filter((k) => k !== "hash" && payload[k] !== undefined && payload[k] !== "")
    .sort()
    .map((k) => `${k}=${payload[k]}`)
    .join("\n");
}

export function telegramHash(botToken: string, payload: Record<string, string>): string {
  const secretKey = createHash("sha256").update(botToken).digest();
  return createHmac("sha256", secretKey).update(telegramDataCheckString(payload)).digest("hex");
}

export function verifyTelegramAuth(raw: unknown, botToken: string, nowMs = Date.now()): TelegramCheck {
  if (!botToken) return { ok: false, reason: "not_configured" };
  if (!raw || typeof raw !== "object") return { ok: false, reason: "missing_fields" };
  const payload = raw as Record<string, unknown>;

  const id = typeof payload.id === "number" || typeof payload.id === "string" ? String(payload.id) : "";
  const hash = typeof payload.hash === "string" ? payload.hash : "";
  const authDate = typeof payload.auth_date === "number" || typeof payload.auth_date === "string" ? String(payload.auth_date) : "";
  if (!id || !/^\d{1,20}$/.test(id) || !/^[0-9a-f]{64}$/i.test(hash) || !/^\d{1,12}$/.test(authDate)) {
    return { ok: false, reason: "missing_fields" };
  }

  const flat: Record<string, string> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (typeof v === "string" || typeof v === "number") flat[k] = String(v);
  }
  const expected = telegramHash(botToken, flat);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(hash.toLowerCase(), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, reason: "bad_signature" };

  const seconds = Number(authDate);
  const now = Math.floor(nowMs / 1000);
  if (seconds > now + 300) return { ok: false, reason: "future" };
  if (now - seconds > TELEGRAM_MAX_AGE_SEC) return { ok: false, reason: "expired" };

  const first = typeof payload.first_name === "string" ? payload.first_name : "";
  const last = typeof payload.last_name === "string" ? payload.last_name : "";
  const displayName = [first, last].filter(Boolean).join(" ").slice(0, 60) || "حساب تيليجرام";
  return { ok: true, id, displayName };
}

/**
 * The browser never sends the raw Telegram payload to the vote endpoint. After a successful
 * verification it receives this short-lived signed binding instead, so a captured payload
 * cannot be replayed against a different vote.
 */
export function signTelegramBinding(secret: string, telegramId: string, ttlSec = 15 * 60, nowMs = Date.now()): string {
  const exp = Math.floor(nowMs / 1000) + ttlSec;
  const sig = createHmac("sha256", secret).update(`tg:${telegramId}:${exp}`).digest("hex").slice(0, 32);
  return `${telegramId}.${exp}.${sig}`;
}

export function readTelegramBinding(secret: string, binding: string | undefined | null, nowMs = Date.now()): { ok: true; id: string } | { ok: false } {
  if (!binding) return { ok: false };
  const [id, exp, sig] = binding.split(".");
  if (!id || !exp || !sig || !/^\d{1,20}$/.test(id) || !/^\d{1,12}$/.test(exp)) return { ok: false };
  if (Number(exp) * 1000 < nowMs) return { ok: false };
  const expected = createHmac("sha256", secret).update(`tg:${id}:${exp}`).digest("hex").slice(0, 32);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false };
  return { ok: true, id };
}

/**
 * Telegram's redirect flow: the visitor leaves for oauth.telegram.org and comes back to our own
 * URL with a signed payload in the query string. No third-party script runs on our pages, so the
 * strict CSP (no 'unsafe-eval') stays intact, and the signature is verified server-side either way.
 */
export function telegramAuthUrl(botToken: string, siteUrl: string): string {
  const botId = botToken.split(":")[0];
  const origin = new URL(siteUrl).origin;
  const returnTo = `${origin}/auth/telegram`;
  const params = new URLSearchParams({ bot_id: botId, origin, return_to: returnTo, request_access: "write" });
  return `https://oauth.telegram.org/auth?${params.toString()}`;
}

export const TELEGRAM_BINDING_COOKIE = "uim_tg";
export const TELEGRAM_NAME_COOKIE = "uim_tg_name";
export const TELEGRAM_BINDING_TTL_SEC = 15 * 60;
