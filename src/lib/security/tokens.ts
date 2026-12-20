import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}

export function hmacHex(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/** Signed "form started" stamp: `${ts}.${hmac}`. Lets the server measure real fill time. */
export function signStamp(secret: string, ts: number): string {
  return `${ts}.${hmacHex(secret, `form:${ts}`).slice(0, 32)}`;
}

export function readStamp(secret: string, stamp: string | undefined | null): number | null {
  if (!stamp) return null;
  const [tsRaw, sig] = stamp.split(".");
  const ts = Number(tsRaw);
  if (!Number.isFinite(ts) || !sig) return null;
  const expected = hmacHex(secret, `form:${ts}`).slice(0, 32);
  return safeEqual(sig, expected) ? ts : null;
}

export const PARTICIPANT_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
export const PUBLIC_TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
