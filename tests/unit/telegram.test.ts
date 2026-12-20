import test from "node:test";
import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { readTelegramBinding, signTelegramBinding, verifyTelegramAuth } from "../../src/lib/telegram.ts";

const TOKEN = "123456:TEST-bot-token";

/** Independent implementation of Telegram's documented algorithm, so the test does not just call the code under test. */
function sign(payload: Record<string, string | number>): string {
  const checkString = Object.keys(payload)
    .filter((k) => k !== "hash")
    .sort()
    .map((k) => `${k}=${payload[k]}`)
    .join("\n");
  const secret = createHash("sha256").update(TOKEN).digest();
  return createHmac("sha256", secret).update(checkString).digest("hex");
}

const now = Math.floor(Date.now() / 1000);
const base = { id: 555001, first_name: "أحمد", last_name: "كريم", username: "ahmed", auth_date: now };

test("a correctly signed payload is accepted and yields only the id and a display name", () => {
  const r = verifyTelegramAuth({ ...base, hash: sign(base) }, TOKEN);
  assert.equal(r.ok, true);
  if (r.ok) {
    assert.equal(r.id, "555001");
    assert.equal(r.displayName, "أحمد كريم");
  }
});

test("a wrong signature is rejected", () => {
  const r = verifyTelegramAuth({ ...base, hash: "a".repeat(64) }, TOKEN);
  assert.deepEqual(r, { ok: false, reason: "bad_signature" });
});

test("changing any signed field invalidates the signature", () => {
  const hash = sign(base);
  const r = verifyTelegramAuth({ ...base, id: 555002, hash }, TOKEN);
  assert.deepEqual(r, { ok: false, reason: "bad_signature" });
});

test("a payload signed with another bot token is rejected", () => {
  const hash = sign(base);
  const r = verifyTelegramAuth({ ...base, hash }, "999:other-token");
  assert.deepEqual(r, { ok: false, reason: "bad_signature" });
});

test("auth_date older than 24 hours is rejected", () => {
  const old = { ...base, auth_date: now - 24 * 60 * 60 - 60 };
  const r = verifyTelegramAuth({ ...old, hash: sign(old) }, TOKEN);
  assert.deepEqual(r, { ok: false, reason: "expired" });
});

test("a far-future auth_date is rejected", () => {
  const future = { ...base, auth_date: now + 3600 };
  const r = verifyTelegramAuth({ ...future, hash: sign(future) }, TOKEN);
  assert.deepEqual(r, { ok: false, reason: "future" });
});

test("missing or malformed fields are rejected before any crypto", () => {
  assert.deepEqual(verifyTelegramAuth({}, TOKEN), { ok: false, reason: "missing_fields" });
  assert.deepEqual(verifyTelegramAuth({ id: 1, auth_date: now, hash: "xyz" }, TOKEN), { ok: false, reason: "missing_fields" });
  assert.deepEqual(verifyTelegramAuth(base, ""), { ok: false, reason: "not_configured" });
});

test("the vote binding is short-lived and bound to one telegram id", () => {
  const b = signTelegramBinding("secret", "555001");
  assert.deepEqual(readTelegramBinding("secret", b), { ok: true, id: "555001" });
  // tampering with the id invalidates it
  assert.deepEqual(readTelegramBinding("secret", "555002" + b.slice(6)), { ok: false });
  // another secret cannot read it
  assert.deepEqual(readTelegramBinding("other", b), { ok: false });
  // expiry
  assert.deepEqual(readTelegramBinding("secret", b, Date.now() + 16 * 60 * 1000), { ok: false });
  assert.deepEqual(readTelegramBinding("secret", undefined), { ok: false });
});
