import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Short-lived proof that this browser proved an Egyptian phone number.
 * Format: `<phoneHash>.<exp>.<sig>`. It carries the phone *hash* (never the number), is signed
 * with a server secret, and expires — so it cannot be forged or replayed from the client side.
 */
export const PHONE_BINDING_TTL_SEC = 60 * 60;
export const PHONE_COOKIE = "uim_ph";

export function signPhoneBinding(secret: string, phoneHash: string, ttlSec = PHONE_BINDING_TTL_SEC, nowMs = Date.now()): string {
  const exp = Math.floor(nowMs / 1000) + ttlSec;
  const sig = createHmac("sha256", secret).update(`ph:${phoneHash}:${exp}`).digest("hex").slice(0, 32);
  return `${phoneHash}.${exp}.${sig}`;
}

export function readPhoneBinding(secret: string, binding: string | undefined | null, nowMs = Date.now()): { ok: true; hash: string } | { ok: false } {
  if (!binding) return { ok: false };
  const [hash, exp, sig] = binding.split(".");
  if (!hash || !exp || !sig || !/^[0-9a-f]{64}$/.test(hash) || !/^\d{1,12}$/.test(exp)) return { ok: false };
  if (Number(exp) * 1000 < nowMs) return { ok: false };
  const expected = createHmac("sha256", secret).update(`ph:${hash}:${exp}`).digest("hex").slice(0, 32);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false };
  return { ok: true, hash };
}
