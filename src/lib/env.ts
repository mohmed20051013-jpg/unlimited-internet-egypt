import "./redis-env";
import { z } from "zod";

const hex64 = z.string().regex(/^[0-9a-f]{64}$/i, "must be 64 hex chars (openssl rand -hex 32)");
const isProd = process.env.NODE_ENV === "production";

const schema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url(),
  DATABASE_URL: z.string().min(1),
  UPSTASH_REDIS_REST_URL: z.string().url().optional().or(z.literal("")),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  DEDUPE_HMAC_SECRET: isProd ? hex64 : z.string().min(16),
  IP_HMAC_SECRET: isProd ? hex64 : z.string().min(16),
  PHONE_HMAC_SECRET: isProd ? hex64 : z.string().min(16),
  FORM_SIGNING_SECRET: isProd ? hex64 : z.string().min(16),
  ADMIN_TOTP_ENC_KEY: hex64,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1),
  TURNSTILE_SECRET_KEY: z.string().min(1),
  TRUST_CLOUDFLARE: z.enum(["true", "false"]).default("false"),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_VERIFY_SERVICE_SID: z.string().optional(),
  ALERT_WEBHOOK_URL: z.string().url().optional().or(z.literal("")),
  /** Telegram Login (optional). The bot token stays server-side; only the username is public. */
  TELEGRAM_BOT_TOKEN: z.string().optional().or(z.literal("")),
  NEXT_PUBLIC_TELEGRAM_BOT_USERNAME: z.string().optional().or(z.literal("")),
  /** true → a participation is accepted only with a verified Telegram account. */
  REQUIRE_TELEGRAM_LOGIN: z.enum(["true", "false"]).default("false"),
  /** Secret Telegram sends back on every webhook call (set with setWebhook). */
  TELEGRAM_WEBHOOK_SECRET: z.string().optional().or(z.literal("")),
  /** Comma-separated Telegram user ids that get an admin dashboard session after Telegram login. */
  ADMIN_TELEGRAM_IDS: z.string().optional().or(z.literal(""))
});

export type Env = z.infer<typeof schema>;
let cached: Env | null = null;

/** Validated lazily (first use at request time), so `next build` does not need production secrets. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration → ${fields}`);
  }
  if (isProd && !parsed.data.UPSTASH_REDIS_REST_URL) {
    throw new Error("UPSTASH_REDIS_REST_URL is required in production (rate limiting and cache need a shared store)");
  }
  cached = parsed.data;
  return cached;
}

export const telegramEnabled = () => {
  const e = env();
  return !!(e.TELEGRAM_BOT_TOKEN && e.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME);
};

export const telegramRequired = () => {
  const e = env();
  return e.REQUIRE_TELEGRAM_LOGIN === "true" && telegramEnabled();
};

export const otpEnabled = () => {
  const e = env();
  return !!(e.TWILIO_ACCOUNT_SID && e.TWILIO_AUTH_TOKEN && e.TWILIO_VERIFY_SERVICE_SID);
};
