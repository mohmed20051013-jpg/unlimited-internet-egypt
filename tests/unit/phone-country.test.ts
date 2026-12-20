import test from "node:test";
import assert from "node:assert/strict";
import { isEgyptianPhone, maskPhone, normalizePhone } from "../../src/lib/phone.ts";
import { signPhoneBinding, readPhoneBinding } from "../../src/lib/phone-binding.ts";

test("Egyptian numbers are normalised from every shape Telegram sends", () => {
  for (const raw of ["+201012345678", "201012345678", "00201012345678", "+20 101 234 5678", "+20-101-234-5678"]) {
    assert.equal(normalizePhone(raw), "+201012345678", raw);
  }
});

test("only +20 mobile numbers count as Egyptian", () => {
  assert.equal(isEgyptianPhone("+201012345678"), true);
  assert.equal(isEgyptianPhone("+201212345678"), true);
  assert.equal(isEgyptianPhone("+201512345678"), true);
  assert.equal(isEgyptianPhone("+966501234567"), false);
  assert.equal(isEgyptianPhone("+20101234567"), false); // too short
  assert.equal(isEgyptianPhone("+442071234567"), false);
  assert.equal(isEgyptianPhone(null), false);
});

test("garbage input is rejected instead of guessed", () => {
  assert.equal(normalizePhone("hello"), null);
  assert.equal(normalizePhone(""), null);
  assert.equal(normalizePhone(null), null);
  assert.equal(normalizePhone("123"), null);
});

test("the phone is masked for the bot reply", () => {
  assert.equal(maskPhone("+201012345678"), "2010••••5678");
});

test("the phone binding is signed, expiring and tamper-proof", () => {
  const hash = "a".repeat(64);
  const b = signPhoneBinding("secret", hash);
  assert.deepEqual(readPhoneBinding("secret", b), { ok: true, hash });
  assert.equal(readPhoneBinding("other-secret", b).ok, false);
  assert.equal(readPhoneBinding("secret", "b".repeat(64) + b.slice(64)).ok, false);
  assert.equal(readPhoneBinding("secret", b, Date.now() + 61 * 60 * 1000).ok, false);
  assert.equal(readPhoneBinding("secret", null).ok, false);
});
