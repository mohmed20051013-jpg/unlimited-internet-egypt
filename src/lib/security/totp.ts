import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/, "").replace(/\s+/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error("invalid base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function hotp(secret: string, counter: number, digits = 6): string {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", key).update(buf).digest();
  const offset = h[h.length - 1] & 0xf;
  const code = (h.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits;
  return code.toString().padStart(digits, "0");
}

export function totp(secret: string, nowMs = Date.now(), stepSec = 30, digits = 6): string {
  return hotp(secret, Math.floor(nowMs / 1000 / stepSec), digits);
}

/** Accepts the previous/current/next step (clock drift). Returns the matched counter or null (for replay protection). */
export function verifyTotp(secret: string, code: string, nowMs = Date.now(), window = 1, stepSec = 30): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const counter = Math.floor(nowMs / 1000 / stepSec);
  for (let i = -window; i <= window; i++) {
    if (hotp(secret, counter + i) === code) return counter + i;
  }
  return null;
}

export function otpauthUri(secret: string, account: string, issuer = "UIE Admin"): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
}

/** AES-256-GCM. keyHex = 64 hex chars. Output: iv.tag.ciphertext (base64url). */
export function encryptSecret(keyHex: string, plaintext: string): string {
  const key = Buffer.from(keyHex, "hex");
  if (key.length !== 32) throw new Error("ADMIN_TOTP_ENC_KEY must be 32 bytes (64 hex chars)");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(plaintext, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

export function decryptSecret(keyHex: string, payload: string): string {
  const key = Buffer.from(keyHex, "hex");
  const [iv, tag, enc] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}
