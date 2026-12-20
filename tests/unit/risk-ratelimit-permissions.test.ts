import test from "node:test";
import assert from "node:assert/strict";
import { evaluateRisk } from "../../src/lib/security/risk.ts";
import { hit, type CounterStore } from "../../src/lib/security/ratelimit-core.ts";
import { can, ROLE_PERMISSIONS } from "../../src/lib/auth/permissions.ts";

test("risk: clean human submission is AUTO_VERIFIED", () => {
  const r = evaluateRisk({ honeypotFilled: false, fillMs: 25_000, displayName: "أحمد", quarantineMode: false });
  assert.equal(r.status, "AUTO_VERIFIED");
  assert.equal(r.score, 0);
});

test("risk: honeypot, too-fast, missing stamp, link name, quarantine → UNDER_REVIEW", () => {
  assert.equal(evaluateRisk({ honeypotFilled: true, fillMs: 30000, quarantineMode: false }).status, "UNDER_REVIEW");
  assert.deepEqual(evaluateRisk({ honeypotFilled: false, fillMs: 500, quarantineMode: false }).flags, ["filled_too_fast"]);
  assert.equal(evaluateRisk({ honeypotFilled: false, fillMs: 500, quarantineMode: false }).status, "UNDER_REVIEW");
  assert.equal(evaluateRisk({ honeypotFilled: false, fillMs: null, quarantineMode: false }).status, "AUTO_VERIFIED"); // 40 < 50, flagged only
  assert.equal(evaluateRisk({ honeypotFilled: false, fillMs: 20000, displayName: "visit www.spam.com", quarantineMode: false }).status, "UNDER_REVIEW");
  assert.equal(evaluateRisk({ honeypotFilled: false, fillMs: 20000, quarantineMode: true }).status, "UNDER_REVIEW");
});

function memStore(): CounterStore & { map: Map<string, number> } {
  const map = new Map<string, number>();
  return { map, async incr(k) { const n = (map.get(k) ?? 0) + 1; map.set(k, n); return n; } };
}

test("rate limit: allows up to limit then blocks; new window resets; keys independent", async () => {
  const s = memStore();
  const t0 = 1_000_000_000_000;
  for (let i = 1; i <= 3; i++) assert.equal((await hit(s, "ip1:vote", 3, 60, t0)).allowed, true);
  const blocked = await hit(s, "ip1:vote", 3, 60, t0);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1 && blocked.retryAfterSec <= 60);
  assert.equal((await hit(s, "ip2:vote", 3, 60, t0)).allowed, true);
  assert.equal((await hit(s, "ip1:vote", 3, 60, t0 + 61_000)).allowed, true);
});

test("permissions matrix", () => {
  assert.equal(can("SUPER_ADMIN", "admins:manage"), true);
  assert.equal(can("MODERATOR", "participations:review"), true);
  assert.equal(can("MODERATOR", "emergency:toggle"), false);
  assert.equal(can("MODERATOR", "export:read"), false);
  assert.equal(can("ANALYTICS_VIEWER", "participations:read"), false);
  assert.equal(can("ANALYTICS_VIEWER", "export:read"), true);
  assert.equal(can("SECURITY_ADMIN", "emergency:toggle"), true);
  assert.equal(can("SECURITY_ADMIN", "participations:review"), false);
  assert.equal(can("UNKNOWN", "analytics:read"), false);
  assert.equal(Object.keys(ROLE_PERMISSIONS).length, 4);
});
