import test from "node:test";
import assert from "node:assert/strict";
import { isOutsideEgypt, requestCountry } from "../../src/lib/country.ts";

process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
process.env.DATABASE_URL = "postgresql://x/y";
process.env.DEDUPE_HMAC_SECRET = "x".repeat(32);
process.env.IP_HMAC_SECRET = "x".repeat(32);
process.env.PHONE_HMAC_SECRET = "x".repeat(32);
process.env.FORM_SIGNING_SECRET = "x".repeat(32);
process.env.ADMIN_TOTP_ENC_KEY = "0".repeat(64);
process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "k";
process.env.TURNSTILE_SECRET_KEY = "s";
process.env.TRUST_CLOUDFLARE = "false";

const req = (headers: Record<string, string>) => new Request("http://localhost:3000/api/vote", { headers });

test("a visitor in Egypt is not challenged", () => {
  const info = requestCountry(req({ "x-vercel-ip-country": "EG" }));
  assert.deepEqual(info, { code: "EG", known: true });
  assert.equal(isOutsideEgypt(info), false);
});

test("a visitor abroad is asked to prove a +20 number", () => {
  assert.equal(isOutsideEgypt(requestCountry(req({ "x-vercel-ip-country": "SA" }))), true);
});

test("a missing header never blocks anyone (dev, self-hosting, other hosts)", () => {
  const info = requestCountry(req({}));
  assert.deepEqual(info, { code: null, known: false });
  assert.equal(isOutsideEgypt(info), false);
});

test("placeholder country codes are treated as unknown", () => {
  assert.equal(requestCountry(req({ "x-vercel-ip-country": "XX" })).known, false);
  assert.equal(requestCountry(req({ "x-vercel-ip-country": "T1" })).known, false);
});

test("Cloudflare's header is only trusted when TRUST_CLOUDFLARE is on", () => {
  assert.equal(requestCountry(req({ "cf-ipcountry": "US" })).known, false);
});
