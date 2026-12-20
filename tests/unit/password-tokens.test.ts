import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword, passwordPolicyError } from "../../src/lib/security/password.ts";
import { randomToken, hmacHex, signStamp, readStamp, safeEqual, PUBLIC_TOKEN_RE, PARTICIPANT_TOKEN_RE } from "../../src/lib/security/tokens.ts";

test("password hash verifies and is salted", async () => {
  const h1 = await hashPassword("CorrectHorse-Battery9");
  const h2 = await hashPassword("CorrectHorse-Battery9");
  assert.notEqual(h1, h2);
  assert.ok(!h1.includes("CorrectHorse"));
  assert.equal(await verifyPassword("CorrectHorse-Battery9", h1), true);
  assert.equal(await verifyPassword("wrong", h1), false);
  assert.equal(await verifyPassword("x", "garbage"), false);
});

test("password policy", () => {
  assert.ok(passwordPolicyError("short"));
  assert.ok(passwordPolicyError("alllowercaseandlong1"));
  assert.equal(passwordPolicyError("Str0ngEnoughPassword"), null);
});

test("tokens: 24-byte public token is 32 chars, 32-byte participant token is 43 chars, all unique", () => {
  const pub = new Set(Array.from({ length: 500 }, () => randomToken(24)));
  assert.equal(pub.size, 500);
  for (const t of pub) assert.match(t, PUBLIC_TOKEN_RE);
  assert.match(randomToken(32), PARTICIPANT_TOKEN_RE);
});

test("hmac is deterministic and keyed", () => {
  assert.equal(hmacHex("k1", "v"), hmacHex("k1", "v"));
  assert.notEqual(hmacHex("k1", "v"), hmacHex("k2", "v"));
});

test("form stamp: valid, tampered, missing", () => {
  const stamp = signStamp("secret", 1_700_000_000_000);
  assert.equal(readStamp("secret", stamp), 1_700_000_000_000);
  assert.equal(readStamp("other", stamp), null);
  assert.equal(readStamp("secret", stamp.replace(/^\d+/, "1")), null);
  assert.equal(readStamp("secret", undefined), null);
  assert.equal(safeEqual("a", "ab"), false);
});
