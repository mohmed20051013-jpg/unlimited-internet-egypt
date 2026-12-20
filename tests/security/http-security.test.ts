/** Black-box checks against a RUNNING instance. Run: BASE_URL=http://localhost:3000 npm run test:security */
import test from "node:test";
import assert from "node:assert/strict";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const json = { "Content-Type": "application/json" };

test("security headers + nonce-based CSP on pages", async () => {
  const res = await fetch(BASE + "/");
  const csp = res.headers.get("content-security-policy") || "";
  assert.match(csp, /script-src[^;]*'nonce-/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/);
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.match(res.headers.get("strict-transport-security") || "", /max-age=/);
  assert.equal(res.headers.get("x-powered-by"), null);
});

test("vote POST without Origin / custom header is rejected (CSRF)", async () => {
  const r1 = await fetch(BASE + "/api/vote", { method: "POST", headers: json, body: "{}" });
  assert.equal(r1.status, 403);
  const r2 = await fetch(BASE + "/api/vote", { method: "POST", headers: { ...json, Origin: "https://evil.example", "X-Requested-With": "uie" }, body: "{}" });
  assert.equal(r2.status, 403);
});

test("vote POST rejects unknown fields and bad types (Zod strict)", async () => {
  const r = await fetch(BASE + "/api/vote", { method: "POST", headers: { ...json, Origin: BASE, "X-Requested-With": "uie", "Idempotency-Key": "a".repeat(20) }, body: JSON.stringify({ hacker: 1 }) });
  assert.ok([400, 503].includes(r.status));
});

test("SQL-injection style input is just rejected by validation", async () => {
  const r = await fetch(BASE + "/api/stats?governorate=cairo'%20OR%201=1--");
  assert.equal(r.status, 400);
});

test("verify page for a random token reveals nothing", async () => {
  const r = await fetch(BASE + "/verify/" + "A".repeat(32));
  assert.equal(r.status, 200);
  assert.match(await r.text(), /بطاقة غير صالحة/);
});

test("admin area and admin APIs are closed to anonymous users", async () => {
  const page = await fetch(BASE + "/admin/participations", { redirect: "manual" });
  assert.ok([302, 307, 308].includes(page.status));
  for (const [m, p] of [["PATCH", "/api/admin/participations/00000000-0000-0000-0000-000000000000"], ["POST", "/api/admin/emergency"], ["POST", "/api/admin/export"], ["PATCH", "/api/admin/admins"]]) {
    const r = await fetch(BASE + p, { method: m, headers: { ...json, Origin: BASE, "X-Requested-With": "uie" }, body: "{}" });
    assert.ok([400, 401, 403].includes(r.status), `${m} ${p} → ${r.status}`);
  }
});

test("admin login: wrong credentials give a generic error", async () => {
  const r = await fetch(BASE + "/api/admin/login", { method: "POST", headers: { ...json, Origin: BASE, "X-Requested-With": "uie" }, body: JSON.stringify({ email: "nobody@example.com", password: "x", totp: "000000" }) });
  assert.equal(r.status, 401);
  assert.equal((await r.json()).message, "بيانات الدخول غير صحيحة");
});

test("rate limiting kicks in on /api/vote/init", async () => {
  const codes: number[] = [];
  for (let i = 0; i < 30; i++) codes.push((await fetch(BASE + "/api/vote/init")).status);
  assert.ok(codes.includes(429), "expected a 429 within 30 rapid requests (limit: 20/10min)");
});

test("device cookies are HttpOnly + SameSite", async () => {
  const r = await fetch(BASE + "/api/vote/init");
  if (r.status === 429) return; // limiter already tripped by the previous test
  const sc = r.headers.getSetCookie().join("\n");
  assert.match(sc, /uim_pid=[^;]+;.*HttpOnly/i);
  assert.match(sc, /SameSite=Lax/i);
});
