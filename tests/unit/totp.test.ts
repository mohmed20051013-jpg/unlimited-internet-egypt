import test from "node:test";
import assert from "node:assert/strict";
import { base32Encode, base32Decode, totp, verifyTotp, generateTotpSecret, encryptSecret, decryptSecret } from "../../src/lib/security/totp.ts";

// RFC 6238 test secret "12345678901234567890"
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

test("base32 round-trip", () => {
  const b = Buffer.from("hello world!");
  assert.deepEqual(base32Decode(base32Encode(b)), b);
});

test("TOTP matches RFC 6238 vector (T=59s → ...287082)", () => {
  assert.equal(totp(RFC_SECRET, 59_000), "287082");
  assert.equal(totp(RFC_SECRET, 1111111109_000), "081804");
});

test("verifyTotp accepts ±1 step and rejects others / malformed", () => {
  const now = 1_700_000_000_000;
  const s = generateTotpSecret();
  assert.notEqual(verifyTotp(s, totp(s, now), now), null);
  assert.notEqual(verifyTotp(s, totp(s, now - 30_000), now), null);
  assert.equal(verifyTotp(s, totp(s, now - 120_000), now), null);
  assert.equal(verifyTotp(s, "abcdef", now), null);
  assert.equal(verifyTotp(s, "12345", now), null);
});

test("AES-GCM secret encryption round-trip and tamper detection", () => {
  const key = "a".repeat(64);
  const enc = encryptSecret(key, "JBSWY3DPEHPK3PXP");
  assert.equal(decryptSecret(key, enc), "JBSWY3DPEHPK3PXP");
  const [iv, tag, ct] = enc.split(".");
  const flipped = Buffer.from(ct, "base64url");
  flipped[0] ^= 1;
  assert.throws(() => decryptSecret(key, [iv, tag, flipped.toString("base64url")].join(".")));
  assert.throws(() => encryptSecret("abcd", "x"));
});
